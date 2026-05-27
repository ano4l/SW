import express from 'express';
import cors from 'cors';
import { audit, all, get, hashPayload, id, initDb, nowIso, run, seedDb } from './db.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

initDb();
seedDb();

app.get('/', (_req, res) => {
  res.type('text/plain').send('VirtuKey Workforce API is running. Open the web app at http://127.0.0.1:5173');
});

function ok(res, data) {
  res.json(data);
}

function bad(res, message, status = 400) {
  res.status(status).json({ error: message });
}

function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function isWithinValidity(pass, atIso) {
  const at = new Date(atIso).getTime();
  if (pass.valid_from && at < new Date(pass.valid_from).getTime()) return false;
  if (pass.valid_until && at > new Date(pass.valid_until).getTime()) return false;
  return true;
}

function getPassByPayload(payload) {
  return get(
    `SELECT p.*, w.full_name, w.person_type, w.employee_number, w.site_id AS worker_site_id,
            w.role_name, w.status AS worker_status, w.induction_status
       FROM passes p
       JOIN workers w ON w.id = p.worker_id
      WHERE p.token = $payload`,
    { $payload: payload }
  );
}

function getWarnings(workerId, siteId, roleName, scannedAt) {
  const warnings = [];
  const induction = get(
    `SELECT * FROM site_inductions WHERE worker_id = $workerId AND site_id = $siteId`,
    { $workerId: workerId, $siteId: siteId }
  );

  if (!induction || induction.status !== 'inducted') {
    warnings.push({ code: 'not_inducted', message: 'Worker has not completed site induction.' });
  } else if (induction.expires_at && new Date(induction.expires_at) < new Date(scannedAt)) {
    warnings.push({ code: 'induction_expired', message: 'Worker site induction has expired.' });
  }

  const requirements = all(
    `SELECT * FROM site_certification_requirements
      WHERE site_id = $siteId AND (role_name IS NULL OR role_name = $roleName)`,
    { $siteId: siteId, $roleName: roleName || '' }
  );

  for (const requirement of requirements) {
    const cert = get(
      `SELECT * FROM certifications
        WHERE worker_id = $workerId AND certification_type = $type AND status = 'active'
        ORDER BY expires_at DESC LIMIT 1`,
      { $workerId: workerId, $type: requirement.certification_type }
    );
    if (!cert) {
      warnings.push({
        code: requirement.block_clock_in ? 'missing_required_cert_blocking' : 'missing_required_cert',
        message: `${requirement.certification_type} is missing.`
      });
      continue;
    }
    if (cert.expires_at && new Date(`${cert.expires_at}T23:59:59`) < new Date(scannedAt)) {
      warnings.push({
        code: requirement.block_clock_in ? 'expired_required_cert_blocking' : 'expired_required_cert',
        message: `${requirement.certification_type} expired on ${cert.expires_at}.`
      });
    }
  }

  return warnings;
}

function resolveEventType(workerId, siteId) {
  const last = get(
    `SELECT event_type FROM clock_events
      WHERE worker_id = $workerId
        AND site_id = $siteId
        AND status IN ('accepted', 'accepted_with_warning')
        AND event_type IN ('clock_in', 'clock_out')
      ORDER BY recorded_at DESC
      LIMIT 1`,
    { $workerId: workerId, $siteId: siteId }
  );
  return last?.event_type === 'clock_in' ? 'clock_out' : 'clock_in';
}

function isDuplicate(workerId, siteId, scannedAt) {
  const last = get(
    `SELECT recorded_at FROM clock_events
      WHERE worker_id = $workerId
        AND site_id = $siteId
        AND status IN ('accepted', 'accepted_with_warning')
      ORDER BY recorded_at DESC
      LIMIT 1`,
    { $workerId: workerId, $siteId: siteId }
  );
  if (!last) return false;
  return Math.abs(new Date(scannedAt).getTime() - new Date(last.recorded_at).getTime()) < 2 * 60 * 1000;
}

function createClockEvent(input) {
  const scannedAt = input.scannedAt || nowIso();
  const station = get(`SELECT * FROM scanner_stations WHERE id = $id`, { $id: input.scannerStationId });
  if (!station) {
    const eventId = id();
    run(
      `INSERT INTO clock_events (id, event_type, source, payload_type, recorded_at, server_received_at, client_event_uuid, raw_payload_hash, status, rejection_reason, warnings)
       VALUES ($id, 'rejected', $source, $payloadType, $recordedAt, $receivedAt, $clientEventUuid, $hash, 'rejected', 'Unknown scanner station', '[]')`,
      {
        $id: eventId,
        $source: input.source || 'external_nfc',
        $payloadType: input.payloadType || 'unknown',
        $recordedAt: scannedAt,
        $receivedAt: nowIso(),
        $clientEventUuid: input.clientEventUuid || id(),
        $hash: hashPayload(input.payload || '')
      }
    );
    return { status: 'rejected', reason: 'Unknown scanner station', eventId };
  }

  run(`UPDATE scanner_stations SET last_seen_at = $now WHERE id = $id`, { $now: nowIso(), $id: station.id });

  const pass = getPassByPayload(input.payload || '');
  if (!pass) {
    const eventId = id();
    run(
      `INSERT INTO clock_events (id, site_id, scanner_station_id, nfc_reader_id, event_type, source, payload_type, recorded_at, server_received_at, client_event_uuid, raw_payload_hash, status, rejection_reason, warnings)
       VALUES ($id, $siteId, $stationId, $readerId, 'rejected', $source, $payloadType, $recordedAt, $receivedAt, $clientEventUuid, $hash, 'rejected', 'Unknown pass token', '[]')`,
      {
        $id: eventId,
        $siteId: station.site_id,
        $stationId: station.id,
        $readerId: input.readerId || null,
        $source: input.source || 'external_nfc',
        $payloadType: input.payloadType || 'unknown',
        $recordedAt: scannedAt,
        $receivedAt: nowIso(),
        $clientEventUuid: input.clientEventUuid || id(),
        $hash: hashPayload(input.payload || '')
      }
    );
    return { status: 'rejected', reason: 'Unknown pass token', eventId };
  }

  if (input.clientEventUuid) {
    const existing = get(`SELECT id FROM clock_events WHERE client_event_uuid = $uuid`, { $uuid: input.clientEventUuid });
    if (existing) return { status: 'duplicate_event_uuid', eventId: existing.id };
  }

  const warnings = [];
  if (pass.status !== 'active') warnings.push({ code: 'pass_inactive', message: `Pass is ${pass.status}.` });
  if (!isWithinValidity(pass, scannedAt)) warnings.push({ code: 'pass_outside_validity', message: 'Pass is outside its valid date range.' });
  if (pass.worker_status !== 'active') warnings.push({ code: 'person_inactive', message: `Person status is ${pass.worker_status}.` });
  if (pass.worker_site_id && pass.worker_site_id !== station.site_id) {
    warnings.push({ code: 'wrong_site', message: 'Person is not assigned to this site.' });
  }
  warnings.push(...getWarnings(pass.worker_id, station.site_id, pass.role_name, scannedAt));

  const blocking = warnings.some((warning) =>
    ['pass_inactive', 'pass_outside_validity', 'person_inactive', 'missing_required_cert_blocking', 'expired_required_cert_blocking'].includes(warning.code)
  );

  if (isDuplicate(pass.worker_id, station.site_id, scannedAt)) {
    warnings.push({ code: 'duplicate_tap', message: 'Tap is within the duplicate protection window.' });
    const eventId = id();
    run(
      `INSERT INTO clock_events (id, worker_id, site_id, scanner_station_id, nfc_reader_id, event_type, source, payload_type, recorded_at, server_received_at, client_event_uuid, raw_payload_hash, status, rejection_reason, warnings)
       VALUES ($id, $workerId, $siteId, $stationId, $readerId, 'duplicate', $source, $payloadType, $recordedAt, $receivedAt, $clientEventUuid, $hash, 'rejected', 'Duplicate tap', $warnings)`,
      {
        $id: eventId,
        $workerId: pass.worker_id,
        $siteId: station.site_id,
        $stationId: station.id,
        $readerId: input.readerId || null,
        $source: input.source || 'external_nfc',
        $payloadType: input.payloadType || 'unknown',
        $recordedAt: scannedAt,
        $receivedAt: nowIso(),
        $clientEventUuid: input.clientEventUuid || id(),
        $hash: hashPayload(input.payload || ''),
        $warnings: JSON.stringify(warnings)
      }
    );
    return { status: 'rejected', reason: 'Duplicate tap', warnings, eventId, worker: pass.full_name };
  }

  const eventType = resolveEventType(pass.worker_id, station.site_id);
  const eventStatus = blocking ? 'rejected' : warnings.length ? 'accepted_with_warning' : 'accepted';
  const eventId = id();

  run(
    `INSERT INTO clock_events (id, worker_id, site_id, scanner_station_id, nfc_reader_id, event_type, source, payload_type, recorded_at, server_received_at, client_event_uuid, raw_payload_hash, status, rejection_reason, warnings)
     VALUES ($id, $workerId, $siteId, $stationId, $readerId, $eventType, $source, $payloadType, $recordedAt, $receivedAt, $clientEventUuid, $hash, $status, $reason, $warnings)`,
    {
      $id: eventId,
      $workerId: pass.worker_id,
      $siteId: station.site_id,
      $stationId: station.id,
      $readerId: input.readerId || null,
      $eventType: eventType,
      $source: input.source || 'external_nfc',
      $payloadType: input.payloadType || 'unknown',
      $recordedAt: scannedAt,
      $receivedAt: nowIso(),
      $clientEventUuid: input.clientEventUuid || id(),
      $hash: hashPayload(input.payload || ''),
      $status: eventStatus,
      $reason: blocking ? 'Blocking access rule failed' : null,
      $warnings: JSON.stringify(warnings)
    }
  );

  audit('clock_event_created', 'clock_event', eventId, { eventType, eventStatus, workerId: pass.worker_id });
  return {
    eventId,
    status: eventStatus,
    eventType,
    warnings,
    worker: {
      id: pass.worker_id,
      fullName: pass.full_name,
      personType: pass.person_type,
      employeeNumber: pass.employee_number
    },
    pass: {
      id: pass.id,
      passType: pass.pass_type,
      validUntil: pass.valid_until
    }
  };
}

app.get('/api/health', (_req, res) => ok(res, { status: 'ok', at: nowIso() }));

app.get('/api/bootstrap', (_req, res) => {
  ok(res, {
    sites: all(`SELECT * FROM sites ORDER BY name`),
    stations: all(`SELECT * FROM scanner_stations ORDER BY name`),
    readers: all(`SELECT * FROM nfc_readers ORDER BY label`),
    workers: all(`SELECT * FROM workers ORDER BY created_at DESC`)
  });
});

app.get('/api/workers', (_req, res) => {
  ok(
    res,
    all(
      `SELECT w.*, s.name AS site_name, o.name AS organization_name,
              p.id AS pass_id, p.token, p.pass_type, p.pass_template, p.valid_from, p.valid_until, p.status AS pass_status
         FROM workers w
         LEFT JOIN sites s ON s.id = w.site_id
         LEFT JOIN organizations o ON o.id = w.organization_id
         LEFT JOIN passes p ON p.worker_id = w.id AND p.status = 'active'
        ORDER BY w.created_at DESC`
    )
  );
});

app.post('/api/workers', (req, res) => {
  const body = req.body || {};
  if (!body.fullName) return bad(res, 'fullName is required');
  const workerId = id();
  const createdAt = nowIso();
  run(
    `INSERT INTO workers (id, full_name, person_type, employee_number, phone, email, site_id, organization_id, role_name, status, induction_status, created_at)
     VALUES ($id, $fullName, $personType, $employeeNumber, $phone, $email, $siteId, $organizationId, $roleName, 'active', $inductionStatus, $createdAt)`,
    {
      $id: workerId,
      $fullName: body.fullName,
      $personType: body.personType || 'employee',
      $employeeNumber: body.employeeNumber || null,
      $phone: body.phone || null,
      $email: body.email || null,
      $siteId: body.siteId || null,
      $organizationId: body.organizationId || null,
      $roleName: body.roleName || null,
      $inductionStatus: body.inductionStatus || 'not_inducted',
      $createdAt: createdAt
    }
  );
  const passId = id();
  const passType = body.personType || 'employee';
  const template = passType === 'visitor' ? 'visitor_orange' : passType === 'subcontractor' ? 'subcontractor_green' : 'employee_blue';
  run(
    `INSERT INTO passes (id, worker_id, token, pass_type, pass_template, valid_from, valid_until, status, issued_at)
     VALUES ($id, $workerId, $token, $passType, $template, $from, $until, 'active', $issuedAt)`,
    {
      $id: passId,
      $workerId: workerId,
      $token: `PASS:${workerId}`,
      $passType: passType,
      $template: template,
      $from: body.validFrom || null,
      $until: body.validUntil || null,
      $issuedAt: createdAt
    }
  );
  audit('worker_created_and_pass_issued', 'worker', workerId, { passId, passType });
  ok(res, get(`SELECT * FROM workers WHERE id = $id`, { $id: workerId }));
});

app.post('/api/workers/:workerId/induct', (req, res) => {
  const worker = get(`SELECT * FROM workers WHERE id = $id`, { $id: req.params.workerId });
  if (!worker) return bad(res, 'Worker not found', 404);
  const siteId = req.body.siteId || worker.site_id;
  if (!siteId) return bad(res, 'siteId is required');
  run(`UPDATE workers SET induction_status = 'inducted' WHERE id = $id`, { $id: worker.id });
  run(
    `INSERT INTO site_inductions (id, worker_id, site_id, status, completed_by, completed_at, expires_at, notes, created_at)
     VALUES ($id, $workerId, $siteId, 'inducted', 'supervisor', $completedAt, $expiresAt, $notes, $createdAt)
     ON CONFLICT(worker_id, site_id) DO UPDATE SET status = 'inducted', completed_at = excluded.completed_at, expires_at = excluded.expires_at, notes = excluded.notes`,
    {
      $id: id(),
      $workerId: worker.id,
      $siteId: siteId,
      $completedAt: nowIso(),
      $expiresAt: req.body.expiresAt || null,
      $notes: req.body.notes || null,
      $createdAt: nowIso()
    }
  );
  audit('induction_completed', 'worker', worker.id, { siteId });
  ok(res, { status: 'inducted' });
});

app.post('/api/workers/:workerId/certifications', (req, res) => {
  const worker = get(`SELECT * FROM workers WHERE id = $id`, { $id: req.params.workerId });
  if (!worker) return bad(res, 'Worker not found', 404);
  if (!req.body.certificationType) return bad(res, 'certificationType is required');
  const certId = id();
  run(
    `INSERT INTO certifications (id, worker_id, certification_type, certificate_number, issued_at, expires_at, status, created_at)
     VALUES ($id, $workerId, $type, $number, $issuedAt, $expiresAt, 'active', $createdAt)`,
    {
      $id: certId,
      $workerId: worker.id,
      $type: req.body.certificationType,
      $number: req.body.certificateNumber || null,
      $issuedAt: req.body.issuedAt || null,
      $expiresAt: req.body.expiresAt || null,
      $createdAt: nowIso()
    }
  );
  audit('certification_added', 'certification', certId, { workerId: worker.id });
  ok(res, get(`SELECT * FROM certifications WHERE id = $id`, { $id: certId }));
});

app.get('/api/scanner-stations', (_req, res) => {
  ok(
    res,
    all(
      `SELECT st.*, s.name AS site_name
         FROM scanner_stations st
         JOIN sites s ON s.id = st.site_id
        ORDER BY st.name`
    )
  );
});

app.post('/api/events/scan', (req, res) => {
  try {
    ok(res, createClockEvent(req.body || {}));
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed')) return bad(res, 'Duplicate client event UUID', 409);
    console.error(error);
    bad(res, 'Could not process scan', 500);
  }
});

app.post('/api/events/manual', (req, res) => {
  const worker = get(`SELECT * FROM workers WHERE id = $id`, { $id: req.body.workerId });
  if (!worker) return bad(res, 'Worker not found', 404);
  if (!req.body.siteId) return bad(res, 'siteId is required');
  if (!req.body.reason) return bad(res, 'reason is required');
  const eventId = id();
  const eventType = req.body.eventType || resolveEventType(worker.id, req.body.siteId);
  run(
    `INSERT INTO clock_events (id, worker_id, site_id, event_type, source, recorded_at, server_received_at, override_reason, client_event_uuid, status, warnings)
     VALUES ($id, $workerId, $siteId, $eventType, 'manual_override', $recordedAt, $receivedAt, $reason, $uuid, 'accepted_with_warning', $warnings)`,
    {
      $id: eventId,
      $workerId: worker.id,
      $siteId: req.body.siteId,
      $eventType: eventType,
      $recordedAt: req.body.recordedAt || nowIso(),
      $receivedAt: nowIso(),
      $reason: req.body.reason,
      $uuid: req.body.clientEventUuid || id(),
      $warnings: JSON.stringify([{ code: 'manual_override', message: req.body.reason }])
    }
  );
  audit('manual_override_created', 'clock_event', eventId, { workerId: worker.id, reason: req.body.reason });
  ok(res, { eventId, status: 'accepted_with_warning', eventType });
});

app.get('/api/events', (_req, res) => {
  const events = all(
    `SELECT e.*, w.full_name, w.person_type, s.name AS site_name, st.name AS station_name
       FROM clock_events e
       LEFT JOIN workers w ON w.id = e.worker_id
       LEFT JOIN sites s ON s.id = e.site_id
       LEFT JOIN scanner_stations st ON st.id = e.scanner_station_id
      ORDER BY e.recorded_at DESC
      LIMIT 100`
  ).map((event) => ({ ...event, warnings: parseJson(event.warnings, []) }));
  ok(res, events);
});

app.get('/api/reports/site/:siteId/live', (req, res) => {
  const workers = all(
    `SELECT w.*, ce.event_type, ce.recorded_at
       FROM workers w
       JOIN (
         SELECT worker_id, MAX(recorded_at) AS latest
           FROM clock_events
          WHERE site_id = $siteId AND status IN ('accepted', 'accepted_with_warning')
          GROUP BY worker_id
       ) latest_events ON latest_events.worker_id = w.id
       JOIN clock_events ce ON ce.worker_id = w.id AND ce.recorded_at = latest_events.latest
      WHERE ce.event_type = 'clock_in'
      ORDER BY ce.recorded_at DESC`,
    { $siteId: req.params.siteId }
  );
  ok(res, { headcount: workers.length, workers });
});

app.get('/api/audit-logs', (_req, res) => {
  ok(res, all(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`).map((log) => ({ ...log, details: parseJson(log.details, {}) })));
});

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`API running on http://localhost:${port}`);
  });
}

export default app;
