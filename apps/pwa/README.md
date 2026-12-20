# MyLife PWA

The web companion lives in `apps/pwa` and is intentionally isolated from the existing Expo app in `apps/mobile`.

## Local development

```bash
cd apps/pwa
npm install
cp .env.example .env.local
npm run dev
```

Add the Firebase Web App configuration to `.env.local`. The PWA can render its UI without Firebase configured; identity and cloud sync are not started until configuration is present.

## Current foundation

- Next.js App Router, TypeScript strict mode and responsive dashboard shell.
- PWA manifest and service-worker registration.
- IndexedDB/Dexie local record store.
- Firebase Web SDK boundary with persistent browser auth and anonymous identity bootstrap.
- Service-worker push event handling.
- Initial Quick View screen demonstrating routines, tasks and capture interactions.

The current dashboard uses clearly temporary in-memory sample records. It is not connected to Firestore and must not be used as if it were synchronized production data.

## Planned Firebase model

- Firebase Anonymous Auth gives each browser installation a persistent UID without a login screen.
- A member profile is distinct from a device. Your iPhone and Mac will be paired to the same member; your wife's iPhone and Mac will be paired to hers.
- Family membership is explicit and separate from personal ownership.
- First-device family creation and additional-device pairing must be implemented through trusted Cloud Functions, with short-lived single-use pairing codes.
- Firestore Security Rules must verify membership and scope; never rely on client-supplied ownerId/familyId alone.
- Identity recovery/linking is required before production. Clearing browser storage otherwise loses an unlinked anonymous identity.
- Push tokens are registered per device and notifications are sent only to devices authorized for that member/family.

## Build and verification

```bash
npm run typecheck
npm run build
```

Do not claim cloud sync, family pairing or push notifications are complete until Firebase project configuration, security rules, Cloud Functions and real-device PWA notification tests are in place.
