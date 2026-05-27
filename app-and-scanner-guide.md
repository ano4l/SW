# Card Assignment And NFC Scanner App Guide

## Purpose

This app issues digital workforce passes and lets physical third-party scanners use those passes to clock people in and out of civil engineering sites.

The worker experience should be simple:

1. Employee opens the app or onboarding link.
2. A digital pass is issued to Apple Wallet or Google Wallet.
3. Employee taps that pass at a physical scanner on site.
4. The scanner communicates with our system.
5. The system records clock-in, clock-out, warnings, and attendance history.

The same pass system can also issue temporary visitor and subcontractor passes, and it can warn supervisors when a worker has not completed induction or has expired competencies.

## What The App Does

### Employee And Worker App Flow

The employee-facing app or onboarding link is mainly for setup. Employees should not need to open the app every day.

Features:

- Worker self-onboarding
- Profile confirmation
- Consent capture
- Pass issue request
- Apple Wallet pass install
- Google Wallet pass install
- Pass status display
- Pass reissue request if the worker changes phones

### Admin And HR Dashboard

Admins and HR use the dashboard to control the system.

Features:

- Create employees
- Approve employee onboarding
- Issue wallet passes
- Reissue lost passes
- Revoke old passes
- Assign workers to sites
- Manage subcontractor companies
- Issue temporary visitor passes
- Issue temporary subcontractor passes
- Track induction status
- Track certifications and expiry dates
- Register scanner stations
- View live attendance
- Review clock history
- Export payroll-ready reports

### Scanner Station

A scanner station is the physical scanning point on site. It may be a fixed kiosk, tablet, laptop, handheld, or rugged scanner device.

Features:

- External NFC scanner connection
- Scanner station authentication
- Site lock
- Worker tap capture
- Clock-in/clock-out result display
- Induction and certification warnings
- Temporary pass expiry warnings
- Offline event queue
- Background sync
- Hardware health reporting

## How Physical Third-Party Scanners Work

The scanners must not be treated as simple generic NFC tag readers unless we are only scanning physical NFC cards or simple NFC tags. Apple Wallet and Google Wallet passes use special wallet protocols.

For phone wallet passes:

- Apple Wallet NFC passes require Apple Value Added Services compatible readers.
- Google Wallet NFC passes require Google Smart Tap compatible readers.
- Generic NFC readers usually cannot read Apple/Google Wallet pass NFC data.
- QR/barcode fallback should be included on every wallet pass.

The scanner must produce a payload that our system can validate. The payload should be an opaque token, not personal data.

Example payload:

```text
PASS:9f7f1ec2-bb6a-40da-a5da-9db8a75a784e
```

The scanner or scanner station sends that payload to the backend:

```json
{
  "scannerStationId": "station-uuid",
  "readerId": "reader-uuid",
  "clientEventUuid": "event-uuid",
  "scannedAt": "2026-05-27T07:15:00+02:00",
  "source": "external_nfc",
  "payloadType": "apple_vas",
  "payload": "PASS:9f7f1ec2-bb6a-40da-a5da-9db8a75a784e"
}
```

The backend then checks:

- Is this scanner registered?
- Is the scanner assigned to this site?
- Is the pass valid?
- Is the pass expired or revoked?
- Is the person an employee, subcontractor, or visitor?
- Is the person allowed at this site?
- Has the person completed induction?
- Are required certifications valid?
- Is this a clock-in or clock-out?
- Is this a duplicate tap?
- Does this event match a scheduled shift?

## Recommended Scanner Integration Options

### Option 1: Dedicated Wallet-Pass Reader

Best for fixed entrances, kiosks, and simple tap-and-go attendance points.

Examples to investigate:

- VTAP readers
- ACS WalletMate II Mini
- ID TECH readers with Apple VAS and Google Smart Tap support

Why this is attractive:

- Purpose-built for Apple Wallet and Google Wallet passes
- Cleaner tap-and-go experience
- Can often output data to a connected app or backend
- Good fit for construction site entrance points

Things to confirm before buying:

- Apple VAS certification
- Google Smart Tap certification
- Ability to read our specific pass type
- How payload data is exposed to our app
- USB, serial, Bluetooth, Ethernet, or cloud connection
- Ruggedness for construction-site use
- Local reseller/support availability

### Option 2: Rugged Mobile Computer

Best when the supervisor needs a handheld device with a screen.

Examples to investigate:

- Zebra TC22 / TC27
- Zebra TC53e / TC58e where supported by Zebra VAS SDK

Why this is attractive:

- Scanner and screen in one device
- Can run an Android scanner station app
- Rugged enterprise hardware
- Useful for mobile supervisors, gates, and roaming site checks

Things to confirm before buying:

- The exact model supports Apple VAS and Google Smart Tap.
- Zebra VAS SDK is available for the model.
- The device can run the planned Android app.
- Battery life is suitable for site shifts.
- Device management is available for fleet control.

### Option 3: Smart Tap-Capable Payment Or Access Terminal

Best when a site already has compatible terminal infrastructure or a vendor can provide a managed terminal.

Google lists many Smart Tap capable terminal providers, including:

- Advanced Card Systems
- Axess
- Castles Technology
- Dot Origin
- Elatec
- HID
- ID TECH
- Ingenico
- MagTek
- PAX
- Socket Mobile
- SpringCard
- Verifone
- Zebra

Why this is attractive:

- Uses proven terminal ecosystems
- Vendor may already handle parts of Smart Tap configuration
- Can support future integrations beyond attendance

Things to confirm before buying:

- Apple VAS support, not only contactless payment support
- Google Smart Tap support
- Whether the terminal can send non-payment pass data to our backend
- Whether vendor APIs/webhooks are available
- Whether the terminal can operate without a payment transaction

### Option 4: QR/Barcode Scanner Fallback

Best as a backup for scanners that cannot read wallet NFC or for sites where NFC setup is delayed.

How it works:

- The same Apple/Google Wallet pass displays a QR code or barcode.
- A normal barcode scanner or camera scanner reads the code.
- The code contains the same opaque pass token.
- Backend processes the scan the same way as an NFC scan.

Why this is important:

- Faster to prototype
- Works with cheaper hardware
- Reduces risk if Apple VAS or Google Smart Tap procurement takes longer
- Useful when a worker's phone does not present the NFC pass correctly

Tradeoff:

- QR codes can be copied more easily than encrypted wallet NFC.
- The dashboard should mark QR events separately from NFC events.

## Where To Get Compatible NFC Scanners

Start with these suppliers and product families:

### VTAP

Website: https://www.vtapnfc.com/

Good fit for:

- Dedicated wallet-pass readers
- Tap-and-go scanner stations
- Apple Wallet and Google Wallet pass reading
- Kiosk or entrance installations

Notes:

- VTAP states its readers are certified for Apple VAS and Google Smart Tap.
- Good first candidate for a proof of concept.

### ACS WalletMate

Website: https://www.acs.com.hk/

Product to investigate:

- WalletMate II Mini

Good fit for:

- Embedded scanner station builds
- Kiosks
- Tablet/laptop-connected readers
- Mixed wallet pass and physical NFC card environments

Notes:

- ACS lists WalletMate II Mini as Apple VAS and Google Smart Tap certified.

### ID TECH

Website: https://idtechproducts.com/

Good fit for:

- Contactless reader integrations
- Wallet pass reading
- Terminal-style scanner deployments

Notes:

- Confirm the exact model supports both Apple VAS and Google Smart Tap.

### Zebra

Website: https://www.zebra.com/

Products to investigate:

- TC22
- TC27
- TC53e
- TC58e

Good fit for:

- Rugged handheld scanner stations
- Android app-based scanning
- Supervisor-operated scanning

Notes:

- Zebra documents a VAS SDK for reading Apple Wallet and Google Wallet passes on certified Zebra mobile computers.
- Confirm supported model list before purchase.

### Google Smart Tap Terminal Providers

Google maintains a list of Smart Tap compatible terminal providers. Useful names to investigate include:

- Advanced Card Systems
- Axess
- Castles Technology
- Contactless Technologies
- Dot Origin
- Elatec
- HID
- ID TECH
- Ingenico
- MagTek
- PAX
- Socket Mobile
- SpringCard
- Verifone
- Zebra

Use this list as a sourcing shortlist, then ask each vendor for written confirmation that their hardware supports:

- Apple VAS
- Google Smart Tap
- Non-payment pass reading
- API/webhook event delivery
- Your intended country and deployment environment

## Procurement Checklist

Before buying scanners, ask vendors these questions:

1. Does the device support Apple VAS for Apple Wallet passes?
2. Does the device support Google Smart Tap for Google Wallet passes?
3. Is the exact model certified, or only the product family?
4. Can the scanner read passes without a payment transaction?
5. Can it output the decrypted pass payload to our app or backend?
6. Does it support USB, Bluetooth, serial, Ethernet, Wi-Fi, or cloud API?
7. Does it provide an SDK?
8. Does it support kiosk mode or unattended scanning?
9. Can it send scanner serial number or reader identity with each event?
10. Can it work offline and queue events, or must our app handle offline queueing?
11. Does it support QR/barcode fallback?
12. Is it rugged enough for dust, heat, rain, and site handling?
13. Is there local support, warranty, and replacement stock?
14. What is the lead time for development units?
15. What Apple/Google configuration steps are required before testing?

## Recommended Proof Of Concept Plan

### Step 1: Build Pass Token And QR Prototype

Create a simple pass token and display it as a QR code first. This lets the backend, dashboard, clock-in/out logic, and scanner station flow be tested before wallet NFC hardware is final.

### Step 2: Order Two Hardware Candidates

Recommended first candidates:

- One dedicated wallet reader, such as VTAP or ACS WalletMate
- One rugged Android device, such as Zebra TC22/TC27

### Step 3: Confirm Wallet NFC Readability

Test:

- Apple Wallet pass tap
- Google Wallet pass tap
- Locked phone behavior
- Unlocked phone behavior
- Multiple passes in wallet
- Invalid pass
- Expired pass
- Temporary visitor pass
- Subcontractor pass

### Step 4: Connect Scanner To Backend

Implement the scanner event API:

```text
POST /events/scan
```

The API should accept scanner identity, reader identity, payload type, pass token, timestamp, and client event UUID.

### Step 5: Run Site-Like Tests

Test:

- Morning rush clock-ins
- Duplicate taps
- Offline queue
- Reconnect sync
- Manual override
- Induction warning
- Expired certification warning
- Visitor pass expiry
- Subcontractor pass expiry

## Visitor And Subcontractor Passes

Visitors and subcontractors use the same pass infrastructure, but their pass type and validity rules are different.

Visitor pass:

- Usually valid for one day
- Site-specific
- Visually distinct
- Auto-expires
- May require host approval

Subcontractor pass:

- Valid for a date range or project
- Linked to subcontractor company
- Visually distinct
- Can require certifications
- Auto-expires or can be revoked early

Wallet design differences:

- Employee pass: company colour and employee label
- Subcontractor pass: subcontractor colour and company label
- Visitor pass: visitor colour and expiry date displayed clearly

## Induction And Competency Verification

Workers can receive passes before they are fully cleared for site work, but the scanner must warn the system when requirements are missing.

Induction flow:

1. Worker receives restricted pass.
2. Worker arrives on site.
3. Supervisor scans worker for induction.
4. Worker completes induction.
5. Supervisor records induction completion.
6. Future clock-ins no longer show induction warning.

Certification flow:

1. Admin uploads certification record.
2. Certification has issue date and expiry date.
3. Site or role defines required certifications.
4. Worker taps scanner.
5. Backend checks requirements.
6. Scanner and dashboard show warning if missing or expired.

Possible warnings:

- Not inducted for this site
- Induction expired
- Working at heights expired
- Plant operator licence missing
- First aid certificate expires soon
- Subcontractor pass expires today
- Visitor pass not valid for this site

## Recommended Architecture

Use the same backend event pipeline for every scan source.

Scan sources:

- `external_nfc`
- `external_qr`
- `phone_nfc_fallback`
- `manual_override`
- `admin_adjustment`

This keeps reporting clean. Payroll and audit screens can show where every event came from and whether it was a normal NFC scan, fallback scan, or manual correction.

## Sources

- Apple Wallet loyalty passes and VAS requirements: https://developer.apple.com/wallet/loyalty-passes/
- Apple contactless passes security overview: https://support.apple.com/guide/security/contactless-passes-in-apple-pay-secbd55491ad/web
- Google Wallet Smart Tap overview and terminal provider list: https://developers.google.com/wallet/smart-tap/introduction/overview
- VTAP NFC wallet reader FAQ: https://www.vtapnfc.com/resources/faq/
- ACS WalletMate II Mini: https://www.acs.com.hk/en/products/625/walletmate-ii-mini-mini-mobile-wallet-nfc-reader-module-apple-vas-google-smart-tap-certified/
- Zebra VAS SDK overview: https://techdocs.zebra.com/nfc-vas/latest/guide/about/
