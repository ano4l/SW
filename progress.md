# NFC Workforce Clock-In System Progress

## Product Direction

Build a card assigning and workforce clock-in system for civil engineering sites. Workers receive NFC-enabled Apple Wallet or Google Wallet passes, then clock in and out by tapping at a site scanner station.

The primary scan method will be external NFC scanner hardware connected to a site device or kiosk. Phone-based scanning remains available as a fallback when the external scanner is unavailable, damaged, out of battery, or not supported at a specific site.

Important hardware assumption: the physical third-party scanners must support the wallet protocol being used. Apple Wallet NFC passes require Apple Value Added Services compatible terminals, and Google Wallet NFC redemption requires Smart Tap capable terminals. If a scanner cannot read wallet NFC payloads, the same wallet pass should include a QR/barcode fallback that the scanner station can read.

The product should cover the full workforce attendance flow:

- Assign digital worker cards
- Let employees request or receive cards through the app
- Register scanner hardware
- Capture clock-ins and clock-outs
- Track live site headcount
- Manage planned shifts
- Track actual shift attendance
- Flag late arrivals, missed clock-outs, early departures, and overtime
- Export approved payroll-ready timesheets

## Current Status

Status: Planning

No implementation has started yet. This document is the working development map for the card assignment app, scanner station workflow, shift tracking, reporting, and payroll features.

## Operating Model

Workers do not need to use an app after onboarding. They receive a wallet pass once, add it to their phone, and tap that pass against a scanner station at the site entrance, site office, or supervisor checkpoint.

Each scanner station belongs to a site and can be linked to one or more supervisors. A scanner station may be:

- A tablet or laptop with a USB NFC reader
- An Android device paired to a Bluetooth NFC reader
- A fixed kiosk with integrated NFC reader
- A supervisor phone using built-in NFC as fallback

Every clock event records both the worker identity and the scan source, so management can audit whether an event came from the primary external scanner, a fallback phone scan, or a manual override.

## Target End-To-End Flow

### Employee Card Issue Flow

1. Employee opens the app or onboarding link.
2. Employee confirms their profile details and consent.
3. Admin, HR, or an automated rule approves card issue.
4. System creates a worker record and pass token.
5. System issues Apple Wallet and/or Google Wallet pass.
6. Employee adds the pass to their phone wallet.
7. Pass is now usable at approved physical third-party scanner stations.

### Physical Scanner Clock-In Flow

1. Worker taps their wallet pass at a third-party NFC scanner.
2. Scanner reads the wallet pass using Apple VAS, Google Smart Tap, or supported barcode/QR fallback.
3. Scanner station sends the scan payload, station ID, reader ID, timestamp, and source to the backend.
4. Backend validates the scanner station and token.
5. Backend resolves the worker, pass status, site assignment, induction status, certification status, and current shift.
6. Backend records the clock event or warning.
7. Scanner station displays the result: accepted, warning, duplicate, restricted, expired, or rejected.
8. Dashboard updates live attendance, shift status, and exception lists.

### Third-Party Scanner Integration Pattern

The system should treat scanners as integration clients. Each scanner station needs a registered identity and must communicate with the backend through an authenticated API.

Required scanner payload:

```json
{
  "scannerStationId": "station-uuid",
  "readerId": "reader-uuid",
  "clientEventUuid": "event-uuid",
  "scannedAt": "2026-05-27T07:15:00+02:00",
  "source": "external_nfc",
  "payloadType": "wallet_nfc",
  "payload": "WORKER:a3f9c2d1-..."
}
```

Supported payload types:

- `apple_vas`
- `google_smart_tap`
- `wallet_nfc`
- `wallet_qr`
- `physical_card_nfc`
- `manual_override`

Scanner integration options:

- Direct API integration: scanner vendor sends events directly to the backend.
- Station app integration: scanner connects to the site tablet/kiosk, and the station app sends events.
- Webhook bridge: scanner vendor posts to a middleware endpoint that normalises events.
- File or batch import: fallback for vendors that cannot send real-time events.

Preferred MVP path:

1. Select scanners that can output a stable wallet payload or QR value.
2. Register each scanner station in the system.
3. Use the station app as the first integration layer.
4. Add direct vendor API/webhook integrations after the core event model is stable.

## Core Users

- Worker: Receives a digital wallet pass and taps at a scanner station to clock in or out.
- Supervisor: Monitors scanner station activity, handles exceptions, and performs manual overrides.
- Project Manager: Reviews live site headcount, shift performance, weekly timesheets, overtime, and disputes.
- Admin / HR: Manages workers, card assignment, scanner hardware, sites, shifts, payroll exports, users, roles, and audit logs.
- Payroll User: Reviews approved timesheets and exports payroll files.
- Visitor: Receives a temporary pass for a limited date range or single-day site visit.
- Subcontractor: Receives a temporary or project-limited pass with a distinct visual style and access rules.

## Key Principles

- External NFC scanners are the default scanning method.
- Phone NFC scanning is a fallback, not the main workflow.
- Manual overrides must always require a reason.
- Clock events are immutable.
- Corrections are recorded as new adjustment events.
- Worker NFC payloads must not contain private personal information.
- The app must work during poor connectivity and sync later.
- The dashboard must show both planned shifts and actual attendance.

## Product Modules

### 1. Worker And Card Assignment

Purpose: Let employees enter the app, receive digital cards, and manage the full pass lifecycle.

Features:

- Worker profile creation
- Employee self-onboarding
- Admin approval workflow
- Employee number assignment
- Phone and email capture
- Worker photo upload
- Site assignment
- Project assignment
- Trade or role assignment
- Apple Wallet pass generation
- Google Wallet pass generation
- SMS pass delivery link
- Email pass delivery link
- Pass status tracking
- Pass reissue flow
- Pass revoke flow
- Worker offboarding flow
- Consent capture for worker data processing
- Different pass templates by person type
- Restricted pass state for not-yet-inducted workers

Pass statuses:

- `pending_issue`
- `issued`
- `active`
- `suspended`
- `revoked`
- `expired`
- `reissued`

Development tasks:

- Build employee onboarding app flow
- Build card issue approval flow
- Define worker model
- Define card/pass model
- Define pass token format
- Generate random worker pass tokens
- Build worker creation API
- Build worker update API
- Build worker search API
- Build Apple Wallet `.pkpass` generation
- Build Google Wallet save link generation
- Store pass delivery records
- Add resend pass link action
- Add revoke pass action
- Add reissue pass action
- Add card assignment audit log

Pass types:

- `employee`
- `subcontractor`
- `visitor`

Person statuses:

- `pending_onboarding`
- `active`
- `restricted`
- `suspended`
- `offboarded`

Access result statuses:

- `accepted`
- `accepted_with_warning`
- `restricted_warning`
- `expired_pass`
- `revoked_pass`
- `invalid_token`
- `duplicate_tap`
- `manual_review_required`

Important implementation notes:

- NFC payload should be a stable opaque token, for example `WORKER:<uuid>`.
- The token should resolve to a worker server-side.
- Do not encode worker name, employee number, phone, or payroll data in the NFC payload.
- Reissued passes should create a new active token and retire the old token.

### 2. Scanner Hardware And Station Management

Purpose: Register and manage physical NFC scanning equipment.

Features:

- Scanner station registration
- External NFC reader registration
- Hardware serial number capture
- Site assignment
- Supervisor assignment
- Device token generation
- Scanner health status
- Last seen timestamp
- Firmware or app version tracking
- Connection type tracking
- Scanner replacement flow
- Scanner deactivation flow

Supported scanner connection types:

- USB HID keyboard wedge
- USB serial
- Bluetooth HID
- Bluetooth serial
- Android external NFC reader SDK
- Integrated kiosk NFC reader
- Phone built-in NFC fallback

Wallet protocol requirements:

- Apple Wallet NFC: scanner or terminal must support Apple Value Added Services.
- Google Wallet NFC: scanner or terminal must support Google Smart Tap.
- Generic NFC readers may not be enough for phone wallet NFC.
- QR/barcode scanning should be included as a practical fallback on the same pass.
- Physical NFC cards can be supported separately if the business later wants plastic cards.

Development tasks:

- Define scanner station model
- Define hardware reader model
- Build scanner registration API
- Build admin scanner management UI
- Build scanner pairing workflow
- Add device token issuing
- Add heartbeat endpoint
- Add scanner health dashboard
- Add scan source recording on every clock event

Suggested tables:

```sql
scanner_stations (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  site_id UUID REFERENCES sites(id),
  supervisor_id UUID REFERENCES users(id),
  station_type TEXT NOT NULL, -- kiosk | tablet | laptop | phone_fallback
  device_token TEXT UNIQUE NOT NULL,
  status TEXT DEFAULT 'active',
  last_seen_at TIMESTAMPTZ,
  app_version TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

nfc_readers (
  id UUID PRIMARY KEY,
  scanner_station_id UUID REFERENCES scanner_stations(id),
  label TEXT,
  serial_number TEXT,
  manufacturer TEXT,
  model TEXT,
  connection_type TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
)
```

### 3. Scanner Station App

Purpose: Capture scans from external NFC reader hardware and submit clock events.

The first production target should be a scanner station app, not a supervisor phone app. Depending on hardware choice, this can be:

- Android tablet app with external NFC reader support
- Web kiosk app receiving USB HID scanner input
- Desktop wrapper app for Windows kiosk or laptop stations
- React Native Android app with built-in NFC fallback

Recommended MVP approach:

- Build a web or Android scanner station interface.
- Support external scanners that act as keyboard wedge devices first.
- Treat each scan as a fast text input payload.
- Add direct NFC SDK integrations later if chosen hardware requires them.

Features:

- Station registration
- Site lock or site selection
- External scanner input listener
- Built-in phone NFC fallback mode
- Scan confirmation view
- Worker name and photo confirmation
- Clock-in/clock-out result
- Live currently-on-site list
- Today's roster
- Expected arrivals
- Missing clock-outs
- Manual override flow
- Offline queue
- Sync status indicator
- Last successful sync timestamp
- Daily scan log
- Error and duplicate tap handling

Scan sources:

- `external_nfc`
- `phone_nfc_fallback`
- `manual_override`
- `admin_adjustment`
- `batch_import`

Development tasks:

- Build station shell UI
- Add station authentication using device token
- Add site lock
- Add USB HID scanner input handling
- Add Bluetooth scanner input handling if needed
- Add phone NFC fallback route
- Add local event queue
- Add background sync
- Add scanner heartbeat
- Add connection state display
- Add failed scan handling
- Add duplicate scan protection
- Add local worker cache for offline confirmation
- Add daily station log

External scanner input flow:

1. Worker taps wallet pass to external NFC reader.
2. Reader outputs the NFC payload to the station app.
3. Station app validates the payload shape.
4. Station app creates a local clock event with `source = external_nfc`.
5. Event is submitted to the backend immediately if online.
6. If offline, event is queued locally.
7. Backend resolves worker, site, action, and event status.
8. Station displays confirmation or warning.

Possible scan warnings:

- Worker has not completed induction.
- Worker certification is expired.
- Worker certification expires soon.
- Worker is not assigned to this site.
- Worker is not assigned to today's shift.
- Pass is temporary and expires today.
- Worker is already clocked in.
- Worker has a missing clock-out from a previous shift.

Fallback phone scan flow:

1. Supervisor opens fallback scan mode.
2. Phone NFC reads the worker pass.
3. App creates clock event with `source = phone_nfc_fallback`.
4. Backend processes the event the same way as external scanner events.
5. Dashboard marks the event as fallback-scanned for audit visibility.

### 4. Backend API

Purpose: Own business logic, pass assignment, scanner stations, clock events, shifts, reporting, payroll, and audit history.

Features:

- Worker management
- Site management
- User and role management
- Card/pass assignment
- Scanner station registration
- External reader registration
- Device authentication
- Clock event ingestion
- Offline batch ingestion
- Manual override ingestion
- Clock-in/out state resolution
- Minimum tap interval protection
- Shift matching
- Shift summaries
- Live site report
- Worker hour report
- Timesheet approval
- Payroll export
- Audit logging
- Apple Wallet update endpoints
- Google Wallet pass state updates

API surfaces:

```text
POST   /workers
GET    /workers
GET    /workers/:workerId
PATCH  /workers/:workerId
POST   /workers/:workerId/pass/issue
POST   /workers/:workerId/pass/reissue
POST   /workers/:workerId/pass/revoke

POST   /sites
GET    /sites
PATCH  /sites/:siteId

POST   /scanner-stations/register
GET    /scanner-stations
GET    /scanner-stations/:stationId
PATCH  /scanner-stations/:stationId
POST   /scanner-stations/:stationId/heartbeat
POST   /scanner-stations/:stationId/readers

POST   /events/clock
POST   /events/batch
POST   /events/manual
GET    /events

POST   /shifts
GET    /shifts
PATCH  /shifts/:shiftId
POST   /shifts/:shiftId/assignments
DELETE /shift-assignments/:assignmentId

GET    /reports/site/:siteId/live
GET    /reports/site/:siteId/roster
GET    /reports/worker/:workerId/hours
GET    /reports/timesheets
POST   /timesheets/:timesheetId/approve
POST   /timesheets/:timesheetId/dispute
GET    /reports/export/payroll
```

Clock event rules:

- The backend determines whether a valid tap is a clock-in or clock-out.
- Clock-in/out state is based on the worker's latest valid event for that site and work period.
- Default duplicate tap interval is 2 minutes.
- Duplicate taps should return a clear warning without creating a second event.
- Overnight shifts must be handled by shift boundaries, not only calendar date.
- Manual overrides require supervisor ID and reason.
- Events from fallback phone scans should remain valid but marked as fallback source.

### 5. Management Dashboard

Purpose: Give managers and HR a clear operating view of cards, scanner stations, attendance, shifts, exceptions, and payroll.

Views:

- Dashboard home
- Live site overview
- Worker management
- Worker detail
- Card/pass assignment
- Scanner stations
- Scanner health
- Shift calendar
- Site roster
- Timesheets
- Exceptions
- Payroll export
- Audit log
- User and role management
- Visitor and subcontractor management
- Induction tracking
- Competency and certification tracking

Detailed features:

- Active site cards with current headcount
- Current workers on site
- Expected workers not yet clocked in
- Workers clocked in but not assigned to shift
- Late arrivals
- Missing clock-outs
- Overtime warnings
- External scanner status per site
- Last scanner heartbeat
- Fallback scan usage count
- Worker pass status
- Visitor pass status
- Subcontractor pass status
- Induction status
- Expired certification warnings
- Reissue pass action
- Revoke pass action
- Weekly timesheet approval
- CSV payroll export
- Audit trail for all sensitive actions

Development tasks:

- Set up dashboard app
- Add login
- Add role-based navigation
- Build worker table
- Build worker detail page
- Build pass assignment actions
- Build scanner station management
- Build live site overview
- Build shift planner
- Build timesheet grid
- Build exceptions queue
- Build payroll export screen
- Build audit log screen
- Build visitor invite flow
- Build subcontractor company management
- Build induction completion flow
- Build competency and certification screens

### 6. Visitor And Subcontractor Management

Purpose: Issue temporary passes to non-employees while keeping site access controlled and auditable.

Features:

- Visitor profile creation
- Subcontractor company creation
- Subcontractor worker profile creation
- Temporary pass issue
- Single-day pass
- Date-range pass
- Site-specific pass
- Project-specific pass
- Auto-expiry at end of validity period
- Visually distinct wallet pass template
- Different colour, logo, and label by pass type
- Dashboard filters for employees, subcontractors, and visitors
- Supervisor warning when a temporary pass is near expiry
- Automatic inactive state after expiry
- Audit trail for temporary pass creation and use

Temporary pass rules:

- Visitor passes default to single day.
- Subcontractor passes default to project or date-range validity.
- Expired temporary passes cannot clock in.
- Temporary passes can be revoked early.
- Temporary pass clock events remain in reporting after expiry.

Suggested tables:

```sql
organizations (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  organization_type TEXT NOT NULL, -- internal | subcontractor | visitor_company
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
)

passes (
  id UUID PRIMARY KEY,
  person_id UUID NOT NULL,
  person_type TEXT NOT NULL, -- employee | subcontractor | visitor
  token TEXT UNIQUE NOT NULL,
  pass_template TEXT NOT NULL,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  status TEXT DEFAULT 'active',
  issued_by UUID REFERENCES users(id),
  issued_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
)
```

### 7. Induction And Competency Verification

Purpose: Prevent silent attendance approval when a worker is not inducted or has expired credentials.

Features:

- Site induction status per worker
- Restricted pass state before induction
- Induction completion event
- Induction expiry date if re-induction is required
- Certification records
- Certification expiry dates
- Required certifications by site, role, or shift
- Scanner warning for missing or expired certifications
- Dashboard exception list
- Certification document upload
- Supervisor induction completion scan
- Admin certification review and approval

Induction rules:

- A worker can be issued a pass before induction.
- Before induction, clock-in attempts are logged with warning status.
- The business must decide whether not-yet-inducted workers are blocked or allowed with warning.
- Induction completion must be recorded by a supervisor or admin.
- Site-specific induction is separate from company-wide onboarding.

Competency rules:

- Certifications have expiry dates.
- Expired required certifications generate scanner warnings.
- Missing required certifications generate scanner warnings.
- Some roles may be blocked from clocking in without valid certification.
- Certification warning events must appear in the dashboard and audit log.

Suggested tables:

```sql
site_inductions (
  id UUID PRIMARY KEY,
  worker_id UUID REFERENCES workers(id),
  site_id UUID REFERENCES sites(id),
  status TEXT DEFAULT 'not_inducted',
  completed_by UUID REFERENCES users(id),
  completed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (worker_id, site_id)
)

certifications (
  id UUID PRIMARY KEY,
  worker_id UUID REFERENCES workers(id),
  certification_type TEXT NOT NULL,
  certificate_number TEXT,
  issued_at DATE,
  expires_at DATE,
  document_url TEXT,
  status TEXT DEFAULT 'active',
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

site_certification_requirements (
  id UUID PRIMARY KEY,
  site_id UUID REFERENCES sites(id),
  role_name TEXT,
  certification_type TEXT NOT NULL,
  required BOOLEAN DEFAULT TRUE,
  block_clock_in BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
)
```

## Shift Tracking Features

Shift tracking turns raw clock events into operational attendance records.

### Shift Scheduling

Features:

- Create shifts by site, date, start time, end time, and role
- Assign workers to shifts
- Bulk assign workers to recurring shifts
- Copy previous week schedule
- View roster per site and day
- Track scheduled versus actual attendance
- Allow open shifts that can be filled later
- Support day shifts and overnight shifts
- Mark shifts as scheduled, active, completed, missed, disputed, or approved

Suggested tables:

```sql
shifts (
  id UUID PRIMARY KEY,
  site_id UUID REFERENCES sites(id),
  name TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  break_minutes INTEGER DEFAULT 0,
  planned_worker_count INTEGER,
  status TEXT DEFAULT 'scheduled',
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
)

shift_assignments (
  id UUID PRIMARY KEY,
  shift_id UUID REFERENCES shifts(id),
  worker_id UUID REFERENCES workers(id),
  role_name TEXT,
  status TEXT DEFAULT 'assigned',
  assigned_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (shift_id, worker_id)
)
```

### Clock-In And Clock-Out Tracking

Features:

- Show first clock-in and last clock-out per worker per shift
- Show all scan events for audit purposes
- Calculate worked minutes
- Subtract configured breaks
- Flag missing clock-in
- Flag missing clock-out
- Flag late clock-in
- Flag early clock-out
- Flag shift overrun
- Flag overtime
- Flag duplicate or suspicious scans
- Show whether scan came from external scanner or phone fallback
- Allow manager disputes
- Allow admin correction through immutable adjustment events

Suggested table:

```sql
shift_day_summaries (
  id UUID PRIMARY KEY,
  worker_id UUID REFERENCES workers(id),
  site_id UUID REFERENCES sites(id),
  shift_id UUID REFERENCES shifts(id),
  work_date DATE NOT NULL,
  first_clock_in TIMESTAMPTZ,
  last_clock_out TIMESTAMPTZ,
  total_minutes INTEGER DEFAULT 0,
  payable_minutes INTEGER DEFAULT 0,
  overtime_minutes INTEGER DEFAULT 0,
  break_minutes INTEGER DEFAULT 0,
  status TEXT DEFAULT 'open',
  flags JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (worker_id, site_id, work_date, shift_id)
)
```

### Worker Shift History

Features:

- Worker profile shows all scheduled and worked shifts
- Filter by date range, site, project, role, and status
- Show scan event timeline for each shift
- Show total worked hours
- Show payable hours
- Show overtime hours
- Show late count
- Show missed shift count
- Export individual worker history
- Identify attendance reliability patterns

### Supervisor Shift Tools

Features:

- Today's roster for selected site
- Expected arrivals
- Currently on site
- Not yet clocked in
- Late workers
- Workers on site but not on roster
- Missing clock-out list
- Manual shift close at end of day
- Reason-required manual adjustments
- Hardware scanner connection status
- Fallback phone scan mode

## Suggested Database Schema

Core tables:

- `workers`
- `person_profiles`
- `organizations`
- `passes`
- `worker_passes`
- `sites`
- `projects`
- `worker_site_assignments`
- `users`
- `roles`
- `scanner_stations`
- `nfc_readers`
- `clock_events`
- `site_inductions`
- `certifications`
- `site_certification_requirements`
- `shifts`
- `shift_assignments`
- `shift_day_summaries`
- `timesheets`
- `timesheet_days`
- `payroll_exports`
- `audit_logs`

Expanded `clock_events` fields:

```sql
clock_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES workers(id),
  site_id UUID REFERENCES sites(id),
  scanner_station_id UUID REFERENCES scanner_stations(id),
  nfc_reader_id UUID REFERENCES nfc_readers(id),
  event_type TEXT NOT NULL,
  source TEXT NOT NULL, -- external_nfc | phone_nfc_fallback | manual_override | admin_adjustment
  device_id UUID,
  supervisor_id UUID REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL,
  server_received_at TIMESTAMPTZ DEFAULT NOW(),
  override_reason TEXT,
  client_event_uuid UUID UNIQUE,
  raw_payload_hash TEXT,
  status TEXT DEFAULT 'accepted',
  rejection_reason TEXT
)
```

Important indexes:

```sql
CREATE INDEX idx_clock_events_worker_recorded_at
  ON clock_events(worker_id, recorded_at);

CREATE INDEX idx_clock_events_site_recorded_at
  ON clock_events(site_id, recorded_at);

CREATE INDEX idx_clock_events_station_recorded_at
  ON clock_events(scanner_station_id, recorded_at);

CREATE INDEX idx_shift_assignments_worker
  ON shift_assignments(worker_id);

CREATE INDEX idx_shifts_site_starts_at
  ON shifts(site_id, starts_at);

CREATE INDEX idx_shift_day_summaries_worker_date
  ON shift_day_summaries(worker_id, work_date);
```

## Development Roadmap

### Phase 0: Hardware Discovery And Technical Prototype

Goal: Confirm scanner hardware behavior before building too much software around assumptions.

Estimated duration: 1-2 weeks

Tasks:

- Choose 2-3 candidate external NFC readers
- Test Apple Wallet pass tap behavior
- Test Google Wallet pass tap behavior
- Confirm whether readers output NDEF payload directly
- Confirm whether readers behave as USB HID keyboard wedge devices
- Confirm Android compatibility
- Confirm Windows or web kiosk compatibility
- Record scanner serial number access options
- Decide MVP scanner connection type
- Build a throwaway scanner input proof of concept

Exit criteria:

- One scanner model is selected for MVP.
- The scanner reliably reads the wallet pass payload.
- The app can capture scanner output without custom driver risk.
- Fallback phone scanning approach is confirmed.

### Phase 1: Foundation And Core Data

Goal: Establish the backend, database, auth, and admin basics.

Estimated duration: 2-3 weeks

Tasks:

- Choose backend stack
- Set up API project
- Set up PostgreSQL
- Add migrations
- Add users and roles
- Add sites
- Add workers
- Add worker site assignments
- Add scanner station tables
- Add clock event table
- Add audit log table
- Add API authentication
- Add role-based authorization
- Add seed data for local testing

Exit criteria:

- Admin can log in.
- Admin can create workers.
- Admin can create sites.
- Admin can register scanner stations.
- API can persist clock event test records.

### Phase 2: Card Assignment MVP

Goal: Issue usable worker passes.

Estimated duration: 2-4 weeks

Tasks:

- Build worker card assignment flow
- Generate pass tokens
- Build Apple Wallet pass generation
- Build Google Wallet save link generation
- Add SMS or email delivery placeholder
- Add pass resend action
- Add pass revoke action
- Add pass reissue action
- Add pass status display
- Add pass audit log entries
- Add employee self-onboarding flow
- Add pass template support for future employee, subcontractor, and visitor variants

Exit criteria:

- Admin can create a worker and issue a pass.
- Employee can open the app or onboarding link and receive an issued pass after approval.
- Worker can add the pass to Apple Wallet or Google Wallet.
- The pass contains an NFC-readable payload.
- Revoked or reissued passes are tracked in the dashboard.

### Phase 3: External Scanner Station MVP

Goal: Clock workers in and out using external NFC scanner hardware.

Estimated duration: 3-5 weeks

Tasks:

- Build scanner station interface
- Add device token authentication
- Lock station to selected site
- Add external scanner input listener
- Parse scan payload
- Validate scan payload format
- Submit clock event to backend
- Display worker confirmation
- Display action: clock-in or clock-out
- Display current site headcount
- Add duplicate tap warning
- Add daily scan log
- Add station heartbeat
- Add scanner health indicator
- Add wallet protocol compatibility logging
- Add QR/barcode fallback payload handling

Exit criteria:

- External scanner can read worker pass.
- Station app records a clock event.
- Backend resolves worker and action.
- Dashboard updates live site headcount.
- Event source is recorded as `external_nfc`.
- Unsupported scanner reads can be identified quickly during testing.

### Phase 4: Visitor, Subcontractor, And Temporary Passes

Goal: Support non-employees with controlled temporary access.

Estimated duration: 2-4 weeks

Tasks:

- Add organization table
- Add person/pass abstraction if needed
- Add subcontractor company management
- Add visitor profile creation
- Add temporary pass issue flow
- Add pass validity date ranges
- Add single-day visitor pass option
- Add visually distinct pass templates
- Add auto-expiry job
- Add temporary pass dashboard filters
- Add temporary pass scanner warnings
- Add temporary pass audit trail

Exit criteria:

- Admin can issue a single-day visitor pass.
- Admin can issue a date-range subcontractor pass.
- Temporary passes look different in wallet.
- Expired temporary passes are rejected automatically.
- Temporary pass activity appears in reports.

### Phase 5: Induction And Competency Verification

Goal: Warn or block attendance when workers are not site-ready.

Estimated duration: 3-5 weeks

Tasks:

- Add site induction model
- Add induction completion event
- Add restricted pass state
- Add worker induction dashboard
- Add certification model
- Add certification document upload
- Add certification expiry tracking
- Add site certification requirements
- Add scanner warnings for not inducted workers
- Add scanner warnings for missing certifications
- Add scanner warnings for expired certifications
- Add dashboard exception queue
- Add audit entries for induction and certification changes

Exit criteria:

- Worker can have a pass before completing induction.
- Not-yet-inducted clock-ins create visible warnings.
- Supervisor or admin can mark induction complete.
- Expired or missing certifications surface during scans.
- Dashboard shows induction and competency exceptions.

### Phase 6: Fallback Scanning And Manual Overrides

Goal: Keep sites running when scanner hardware cannot be used.

Estimated duration: 2-3 weeks

Tasks:

- Add phone built-in NFC fallback mode
- Mark fallback events as `phone_nfc_fallback`
- Add manual override screen
- Require reason for manual events
- Add supervisor identity to override events
- Add override review queue
- Add fallback scan reporting
- Add station unavailable status

Exit criteria:

- Supervisor can scan with a phone if external scanner fails.
- Supervisor can manually clock workers in or out with a reason.
- Dashboard clearly shows fallback and manual events.
- Admin can audit why fallback methods were used.

### Phase 7: Offline Reliability

Goal: Support construction sites with unstable connectivity.

Estimated duration: 3-5 weeks

Tasks:

- Add local event queue
- Add client event UUID generation
- Add background sync
- Add sync retry strategy
- Add server-side deduplication
- Add local worker cache
- Add local site roster cache
- Add offline confirmation states
- Add conflict handling for out-of-order events
- Add failed sync review screen

Exit criteria:

- Events can be captured offline.
- Events sync when connectivity returns.
- Duplicate syncs do not create duplicate clock records.
- Supervisors can see what is queued and what has synced.

### Phase 8: Shift Management

Goal: Let users plan, track, and review shifts instead of only raw clock events.

Estimated duration: 4-6 weeks

Tasks:

- Add shifts table
- Add shift assignments table
- Add shift summaries
- Build shift creation API
- Build worker shift assignment API
- Build shift calendar dashboard
- Build roster dashboard
- Match clock events to shifts
- Calculate first clock-in and last clock-out
- Calculate worked minutes
- Calculate payable minutes
- Calculate overtime minutes
- Flag late arrivals
- Flag early departures
- Flag missed clock-ins
- Flag missing clock-outs
- Add worker shift history page
- Add supervisor roster view

Exit criteria:

- Admin or manager can schedule shifts.
- Workers can be assigned to shifts.
- Scanner station shows today's roster.
- Dashboard compares scheduled versus actual attendance.
- Managers can review shift exceptions.

### Phase 9: Timesheets And Payroll

Goal: Produce reliable payroll-ready outputs.

Estimated duration: 4-6 weeks

Tasks:

- Build weekly timesheet grid
- Add daily approval status
- Add weekly approval status
- Add configurable overtime rules
- Add configurable break rules
- Add dispute workflow
- Add manager approval workflow
- Add payroll export filters
- Export CSV by pay period
- Export by site, project, and worker
- Store payroll export history
- Add export audit trail

Exit criteria:

- Managers can review weekly timesheets.
- Overtime is calculated and visible.
- Exceptions are resolved before export.
- Payroll CSV can be exported without manual re-entry.

### Phase 10: Security, Compliance, And Scale

Goal: Prepare the platform for production use.

Estimated duration: 3-5 weeks

Tasks:

- Enforce API-level role-based access control
- Add HTTPS-only deployment
- Store worker photos privately
- Use pre-signed photo URLs
- Add POPIA consent tracking
- Add data retention rules
- Add right-to-erasure workflow for offboarded workers
- Add Apple Wallet push update support
- Add Google Wallet inactive/expired state updates
- Add rate limiting
- Add structured logging
- Add monitoring and alerts
- Add performance testing
- Add query optimisation
- Add dashboard WebSocket or polling strategy

Exit criteria:

- Access is role-limited.
- Sensitive data is protected.
- Passes can be revoked reliably.
- Scanner station health is visible.
- Reports perform acceptably with production-scale event volume.

## MVP Scope

Recommended first build:

- Worker management
- Site management
- Scanner station management
- External NFC scanner input
- Card/pass assignment
- Clock-in/out API
- Live site headcount
- Basic worker clock history
- Manual overrides
- Phone NFC fallback
- Event source tracking
- Employee app/onboarding link
- Temporary visitor pass
- Temporary subcontractor pass
- Basic induction warning
- Basic certification expiry warning

Defer until after MVP:

- Full shift scheduling
- Payroll export
- Advanced overtime rules
- Apple Wallet push update service
- WebSocket live updates
- POPIA self-service workflows
- Advanced scanner SDK integrations
- Advanced competency rules by role
- Full subcontractor compliance packs

## Testing Plan

Hardware tests:

- External scanner reads Apple Wallet pass
- External scanner reads Google Wallet pass
- External scanner confirms Apple VAS or Google Smart Tap capability
- QR/barcode fallback works on the same wallet pass
- Scanner works after station restart
- Scanner works after network loss
- Scanner handles rapid repeated taps
- Scanner rejects invalid payloads
- Fallback phone scan works when external scanner is unavailable

Backend tests:

- Clock-in/out state resolution
- Duplicate tap prevention
- Offline batch deduplication
- Manual override validation
- Role-based access control
- Shift matching
- Overtime calculation
- Payroll export formatting

Dashboard tests:

- Worker creation
- Pass issue, revoke, and reissue
- Employee self-onboarding approval
- Visitor temporary pass issue
- Subcontractor temporary pass issue
- Temporary pass auto-expiry
- Induction completion
- Certification expiry warning
- Scanner station registration
- Live headcount refresh
- Shift calendar filtering
- Timesheet approval
- Exception review
- Payroll export

## Key Risks

- External NFC scanner compatibility must be proven early.
- Some scanners may output only card IDs rather than wallet NDEF payloads.
- Apple Wallet NFC behavior may require specific pass setup and certificates.
- Google Wallet NFC behavior may differ by Android device and wallet configuration.
- USB HID scanner input is simple but may need careful focus handling in the station app.
- Offline sync must be carefully deduplicated.
- Clock-in/out rules need clear handling for missed taps and overnight shifts.
- Payroll exports need to match the exact payroll system format used by the business.
- Sites may need rugged hardware, power backup, and mounting decisions.
- Temporary passes need strict expiry handling to avoid unintended access.
- Induction warnings must be visible without blocking legitimate admin workflows.
- Certification requirements can become complex if they differ by role, site, and project.

## Open Decisions

- Backend stack: Node.js with Express or Python with FastAPI
- Scanner station app type: web kiosk, Android app, desktop wrapper, or hybrid
- First external NFC scanner model
- Scanner connection type for MVP
- Dashboard component library
- SMS provider
- Hosting provider
- Object storage provider
- Payroll export target format
- Whether shifts can span midnight
- Whether workers can clock into unassigned sites
- Whether supervisor approval is required before payroll export
- Whether scanner stations are fixed to a site or can be moved between sites
- Whether fallback phone scans require manager review
- Whether not-yet-inducted workers are blocked or only warned
- Whether expired certifications block clock-in or only warn
- Whether visitors can clock in/out or only be checked in/out
- Whether subcontractor companies can self-manage their workers
- Whether temporary passes require host approval

## Immediate Next Steps

1. Select candidate external NFC scanners.
2. Build a small scanner input proof of concept.
3. Confirm Apple Wallet and Google Wallet payload readability.
4. Confirm whether the scanner supports Apple VAS and Google Smart Tap.
5. Add QR/barcode fallback to the pass design.
6. Choose the scanner station platform.
7. Choose the backend stack.
8. Create the first database migrations.
9. Build worker, site, scanner station, pass, and clock event models.
10. Implement basic pass token generation.
11. Build employee onboarding and card assignment UI.
12. Build external scanner station MVP.
13. Add visitor and subcontractor temporary pass flows.
14. Add induction and certification warning logic.
