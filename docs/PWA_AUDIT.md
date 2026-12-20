# MyLife PWA Audit

Date: 2026-12-20  
Scope: `apps/pwa`, `firestore.rules`, `firestore.indexes.json`, `firebase.json`  
Firebase project already connected: `my-life-96`

## Current architecture

The PWA is a Next.js 15 App Router client under `apps/pwa`. Identity is Firebase Anonymous Auth. A Cloud Function maps each browser UID to a member and family. Personal records live in `members/{memberId}/records`; shared records live in `families/{familyId}/records`. Dexie/IndexedDB is the local-first store. Firestore snapshots refresh the cache. JSON v1 remains the interchange format with the native app.

```text
UI -> local Dexie write -> Firestore transaction -> snapshot merge
Onboarding/pairing/reminders/tokens -> Cloud Functions (europe-west1)
```

The native Expo app in `apps/mobile` is out of scope for this PWA work.

## Feature inventory

| Area | Status |
|---|---|
| Anonymous auth and profile restore | Working |
| Create family / pair device / invite member | Working |
| Quick View routines, tasks, captures | Working, limited fields |
| Personal/family save scope | Working |
| Dexie pending-write retry | Working, stops at first error |
| JSON import/export v1 | Partial, lossy |
| Reminder schedule + FCM register | Partial |
| Scriptable read token | Working |
| Firestore rules + emulator tests | Partial coverage |
| Goals, reading, finance, notes, journal | Missing UI; portable import only |
| Device management, dark mode, install icons | Missing |

## Working functionality

- Local persist-then-sync for routine, task, capture and portable records
- Server-owned `users/{uid}` mappings; clients cannot rewrite identity
- Hashed, expiring, single-use pairing codes
- Family size capped at two members
- Client Firestore deletes denied; tombstones used instead
- Catch-all deny for undeclared collections
- CI typecheck, production build, rules tests, Functions build

## Missing functionality

- Design-system shell with real routes, dark mode, and registered service worker
- Task edit/filter/search/due dates/recurrence
- Routine recurrence, completion history, streaks, calendar
- Capture convert/archive/process workflow
- Reminder list, cancel, preferences
- Goals, reading/learning, finance ledger, notes, journal
- Family device list, revoke, leave
- Import preview, duplicate handling, restore confirmation
- App Check, pairing throttle, identity recovery

## Security and reliability assessment

High:
- No App Check or Function rate limits; pairing codes can be guessed online
- Anonymous identity is the account; clearing site data orphans cloud mapping
- Family record updates can rewrite `ownerId`
- Conflict winner is client `updatedAtMs`, which rules do not bound
- Service worker is never registered, so install/offline shell/FCM ready-state are unreliable

Medium:
- Personal record isolation is otherwise sound
- `flushPending` stops at the first failure
- Deletes skip last-write-wins and pending edits can resurrect tombstones
- Import writes immediately without preview or entity validation
- Scriptable tokens last 90 days and cannot be listed after the one-time display
- Reminder dispatcher is not idempotent

## Technical debt

- Entire product UI lives in one client page with Firestore/Functions calls
- No lint script; CI uses npm while the lockfile is pnpm
- `.env.example` is gitignored and missing
- Manifest has only an SVG icon
- Domain types `SyncEnvelope` and `DeviceRegistration` drift from runtime writes
- Zustand is installed and unused

## Implementation status

The PWA now has a routed shell, registered service worker, install icons, dark mode, dashboard, tasks, routines with completion history, capture processing, reminders, goals, reading, finance ledger, notes, journal, family device management, conflict prompts, and import preview. Remaining production gates are physical-device install/push/sync, identity linking, App Check, and attachment storage.

Finance investment tracking is deferred. Native iOS work is out of scope.
