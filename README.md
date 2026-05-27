# Solid Wedge Workforce MVP

End-to-end local MVP for card assignment, third-party scanner clock events, temporary passes, induction warnings, and competency warnings.

## Run Locally

```powershell
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

The API runs on:

```text
http://localhost:4000
```

## Run The React Native Mobile App

Start the API first:

```powershell
npm run dev -w api
```

Then start Expo:

```powershell
npm run dev:mobile
```

The mobile app uses:

```text
http://localhost:4000/api
```

When testing on a physical phone, set the API URL to your computer's LAN address:

```powershell
$env:EXPO_PUBLIC_API_URL="http://YOUR-LAN-IP:4000/api"
npm run dev:mobile
```

## Deploy The Web App To Vercel

The repo includes `vercel.json`, so Vercel can deploy the web dashboard and API from the repo root.

Recommended Vercel project settings:

```text
Framework Preset: Other
Build Command: npm run vercel-build
Output Directory: web/dist
Install Command: npm install
Node.js Version: 22.x
```

Routes:

- `/` serves the React web app.
- `/api/*` is handled by the Express API through Vercel Functions.

Important: the current API uses SQLite demo storage. On Vercel it writes to `/tmp`, which is temporary serverless storage. This is fine for a deployable demo, but production should move to a hosted database such as Neon Postgres, Supabase Postgres, or Vercel Postgres.

## What Is Built

- Node/Express API
- Local SQLite database using Node's built-in SQLite module
- React dashboard and scanner station UI
- React Native mobile app in `mobile/`
- Admin mobile state for all activity
- Contractor mobile state with expandable tap card
- Worker, subcontractor, and visitor pass issue flow
- Pass token and QR display
- External scanner event simulation
- Clock-in/out state resolution
- Duplicate tap protection
- Manual warning pipeline
- Site induction completion
- Certification expiry warning demo
- Live event history

## Important Files

- `api/src/server.js`: API routes and scan processing rules
- `api/src/db.js`: SQLite schema and seed data
- `web/src/App.tsx`: dashboard, onboarding, pass cards, and scanner station UI
- `web/src/App.css`: app styling
- `progress.md`: development roadmap
- `app-and-scanner-guide.md`: app and hardware sourcing guide

## Scanner Integration Shape

Third-party scanners should eventually call:

```text
POST /api/events/scan
```

Payload:

```json
{
  "scannerStationId": "station-uuid",
  "readerId": "reader-uuid",
  "clientEventUuid": "event-uuid",
  "scannedAt": "2026-05-27T07:15:00+02:00",
  "source": "external_nfc",
  "payloadType": "apple_vas",
  "payload": "PASS:worker-or-pass-token"
}
```

The backend validates the scanner, pass, site assignment, induction state, certifications, duplicate taps, and current clock state.
