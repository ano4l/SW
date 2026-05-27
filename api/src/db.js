import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.VERCEL ? join('/tmp', 'virtukey-data') : join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, 'workforce.sqlite'));
db.exec('PRAGMA foreign_keys = ON;');

export function nowIso() {
  return new Date().toISOString();
}

export function id() {
  return randomUUID();
}

export function hashPayload(payload) {
  return createHash('sha256').update(payload).digest('hex');
}

export function all(sql, params = {}) {
  return db.prepare(sql).all(params);
}

export function get(sql, params = {}) {
  return db.prepare(sql).get(params);
}

export function run(sql, params = {}) {
  return db.prepare(sql).run(params);
}

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT,
      project_code TEXT,
      timezone TEXT DEFAULT 'Africa/Johannesburg',
      active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      organization_type TEXT NOT NULL,
      contact_name TEXT,
      contact_email TEXT,
      contact_phone TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      person_type TEXT NOT NULL DEFAULT 'employee',
      employee_number TEXT,
      phone TEXT,
      email TEXT,
      photo_url TEXT,
      site_id TEXT REFERENCES sites(id),
      organization_id TEXT REFERENCES organizations(id),
      role_name TEXT,
      status TEXT DEFAULT 'pending_onboarding',
      induction_status TEXT DEFAULT 'not_inducted',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS passes (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES workers(id),
      token TEXT UNIQUE NOT NULL,
      pass_type TEXT NOT NULL,
      pass_template TEXT NOT NULL,
      valid_from TEXT,
      valid_until TEXT,
      status TEXT DEFAULT 'active',
      issued_at TEXT NOT NULL,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS scanner_stations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      site_id TEXT NOT NULL REFERENCES sites(id),
      station_type TEXT NOT NULL DEFAULT 'kiosk',
      device_token TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'active',
      last_seen_at TEXT,
      app_version TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nfc_readers (
      id TEXT PRIMARY KEY,
      scanner_station_id TEXT NOT NULL REFERENCES scanner_stations(id),
      label TEXT,
      serial_number TEXT,
      manufacturer TEXT,
      model TEXT,
      connection_type TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      last_seen_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_inductions (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES workers(id),
      site_id TEXT NOT NULL REFERENCES sites(id),
      status TEXT DEFAULT 'not_inducted',
      completed_by TEXT,
      completed_at TEXT,
      expires_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(worker_id, site_id)
    );

    CREATE TABLE IF NOT EXISTS certifications (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES workers(id),
      certification_type TEXT NOT NULL,
      certificate_number TEXT,
      issued_at TEXT,
      expires_at TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_certification_requirements (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL REFERENCES sites(id),
      role_name TEXT,
      certification_type TEXT NOT NULL,
      block_clock_in INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clock_events (
      id TEXT PRIMARY KEY,
      worker_id TEXT REFERENCES workers(id),
      site_id TEXT REFERENCES sites(id),
      scanner_station_id TEXT REFERENCES scanner_stations(id),
      nfc_reader_id TEXT REFERENCES nfc_readers(id),
      event_type TEXT NOT NULL,
      source TEXT NOT NULL,
      payload_type TEXT,
      recorded_at TEXT NOT NULL,
      server_received_at TEXT NOT NULL,
      override_reason TEXT,
      client_event_uuid TEXT UNIQUE,
      raw_payload_hash TEXT,
      status TEXT DEFAULT 'accepted',
      rejection_reason TEXT,
      warnings TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL REFERENCES sites(id),
      name TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      break_minutes INTEGER DEFAULT 0,
      status TEXT DEFAULT 'scheduled',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_clock_events_worker_recorded_at ON clock_events(worker_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_clock_events_site_recorded_at ON clock_events(site_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_passes_token ON passes(token);
  `);
}

export function audit(action, entityType, entityId, details = {}, actor = 'system') {
  run(
    `INSERT INTO audit_logs (id, actor, action, entity_type, entity_id, details, created_at)
     VALUES ($id, $actor, $action, $entityType, $entityId, $details, $createdAt)`,
    {
      $id: id(),
      $actor: actor,
      $action: action,
      $entityType: entityType,
      $entityId: entityId,
      $details: JSON.stringify(details),
      $createdAt: nowIso()
    }
  );
}

export function seedDb() {
  const existing = get('SELECT id FROM sites LIMIT 1');
  if (existing) {
    ensureDemoComplements(existing.id);
    return;
  }

  const siteId = id();
  const orgId = id();
  const stationId = id();
  const readerId = id();
  const employeeId = id();
  const employeePassId = id();
  const subId = id();
  const subPassId = id();

  run(
    `INSERT INTO sites (id, name, address, project_code, created_at)
     VALUES ($id, 'N2 Bridge Works', 'Cape Town, Western Cape', 'CIV-204', $createdAt)`,
    { $id: siteId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO organizations (id, name, organization_type, contact_name, created_at)
     VALUES ($id, 'Solid Wedge Civil', 'internal', 'HR Office', $createdAt)`,
    { $id: orgId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO scanner_stations (id, name, site_id, station_type, device_token, last_seen_at, created_at)
     VALUES ($id, 'Gate A Scanner', $siteId, 'kiosk', $token, $seenAt, $createdAt)`,
    { $id: stationId, $siteId: siteId, $token: `DEV-${randomUUID()}`, $seenAt: nowIso(), $createdAt: nowIso() }
  );
  run(
    `INSERT INTO nfc_readers (id, scanner_station_id, label, manufacturer, model, connection_type, created_at)
     VALUES ($id, $stationId, 'Primary Reader', 'VTAP/ACS compatible', 'Wallet NFC Reader', 'usb_hid', $createdAt)`,
    { $id: readerId, $stationId: stationId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO workers (id, full_name, person_type, employee_number, phone, email, site_id, organization_id, role_name, status, induction_status, created_at)
     VALUES ($id, 'John Siteworker', 'employee', 'EMP-0042', '+27000000001', 'john@example.com', $siteId, $orgId, 'General Worker', 'active', 'not_inducted', $createdAt)`,
    { $id: employeeId, $siteId: siteId, $orgId: orgId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO passes (id, worker_id, token, pass_type, pass_template, status, issued_at)
     VALUES ($id, $workerId, $token, 'employee', 'employee_blue', 'active', $issuedAt)`,
    { $id: employeePassId, $workerId: employeeId, $token: `PASS:${employeeId}`, $issuedAt: nowIso() }
  );
  run(
    `INSERT INTO workers (id, full_name, person_type, employee_number, phone, email, site_id, role_name, status, induction_status, created_at)
     VALUES ($id, 'Nomsa Crane', 'subcontractor', 'SUB-1008', '+27000000002', 'nomsa@example.com', $siteId, 'Crane Operator', 'active', 'inducted', $createdAt)`,
    { $id: subId, $siteId: siteId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO passes (id, worker_id, token, pass_type, pass_template, valid_from, valid_until, status, issued_at)
     VALUES ($id, $workerId, $token, 'subcontractor', 'subcontractor_green', $from, $until, 'active', $issuedAt)`,
    {
      $id: subPassId,
      $workerId: subId,
      $token: `PASS:${subId}`,
      $from: nowIso(),
      $until: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
      $issuedAt: nowIso()
    }
  );
  run(
    `INSERT INTO certifications (id, worker_id, certification_type, certificate_number, issued_at, expires_at, created_at)
     VALUES ($id, $workerId, 'Plant Operator Licence', 'POL-8841', '2025-01-10', '2026-04-30', $createdAt)`,
    { $id: id(), $workerId: subId, $createdAt: nowIso() }
  );
  run(
    `INSERT INTO site_inductions (id, worker_id, site_id, status, completed_by, completed_at, created_at)
     VALUES ($id, $workerId, $siteId, 'inducted', 'seed', $completedAt, $createdAt)`,
    { $id: id(), $workerId: subId, $siteId: siteId, $completedAt: nowIso(), $createdAt: nowIso() }
  );
  run(
    `INSERT INTO site_certification_requirements (id, site_id, role_name, certification_type, block_clock_in, created_at)
     VALUES ($id, $siteId, NULL, 'Working at Heights', 0, $createdAt)`,
    { $id: id(), $siteId: siteId, $createdAt: nowIso() }
  );
  audit('seeded_demo_data', 'system', 'demo', { siteId, stationId });
  ensureDemoComplements(siteId);
}

function ensureDemoComplements(siteId) {
  const requirement = get(
    `SELECT id FROM site_certification_requirements
      WHERE site_id = $siteId AND certification_type = 'Working at Heights'`,
    { $siteId: siteId }
  );
  if (!requirement) {
    run(
      `INSERT INTO site_certification_requirements (id, site_id, role_name, certification_type, block_clock_in, created_at)
       VALUES ($id, $siteId, NULL, 'Working at Heights', 0, $createdAt)`,
      { $id: id(), $siteId: siteId, $createdAt: nowIso() }
    );
  }

  const inductedWorkers = all(
    `SELECT id FROM workers WHERE site_id = $siteId AND induction_status = 'inducted'`,
    { $siteId: siteId }
  );
  for (const worker of inductedWorkers) {
    const induction = get(
      `SELECT id FROM site_inductions WHERE worker_id = $workerId AND site_id = $siteId`,
      { $workerId: worker.id, $siteId: siteId }
    );
    if (!induction) {
      run(
        `INSERT INTO site_inductions (id, worker_id, site_id, status, completed_by, completed_at, created_at)
         VALUES ($id, $workerId, $siteId, 'inducted', 'seed', $completedAt, $createdAt)`,
        { $id: id(), $workerId: worker.id, $siteId: siteId, $completedAt: nowIso(), $createdAt: nowIso() }
      );
    }
  }
}
