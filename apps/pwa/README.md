# MyLife PWA

The PWA is a separate web companion under `apps/pwa`; the Expo app under `apps/mobile` remains unchanged. It supports two family members across multiple iPhone and Mac browser installations.

## Local development

```bash
cd apps/pwa
npm install
cp .env.example .env.local
npm run dev
``

## Firebase setup and deployment

1. Use Node.js 24.12+ locally and in Vercel. Create a Firebase project and register a Web App.
2. Enable Authentication > Sign-in method > Anonymous.
3. Enable Cloud Firestore and Cloud Messaging.
4. Add the Firebase web config and VAPID public key to `.env.local`.
5. Install Firebase CLI and authenticate: `npm install -g firebase-tools && firebase login`.
6. Select the project: `firebase use --add`.
7. Install/build Functions: `cd apps/pwa/functions && npm install && npm run build`.
8. From repository root run `firebase deploy --only firestore:rules,firestore:indexes,functions`.
9. Deploy the Next.js app to Vercel and add the same `NEXT_PUBLIC_FIREBASE_*` environment variables.

## Household pairing

- First device: create family workspace; it becomes member 1 and owner.
- On the same member's next device: generate a **Pair my other device** code and redeem it on the new device. It links the new browser UID to the existing member.
- For the second person: generate an **Invite family member** code and redeem it on their first device. That creates member 2.
- The second person can generate a device code to pair their Mac/iPhone as the same member.
- Pairing codes expire in 10 minutes and are single-use.

## Data ownership and sync

- Personal records live under `members/{memberId}/records`.
- Shared records live under `families/{familyId}/records`.
- Firestore rules derive membership from server-created `users/{uid}` mappings; clients cannot write those mappings.
- Dexie stores local records. Writes are persisted locally first and then sent to Firestore. Pending writes are retried on reconnect.
- Concurrent edits use last-write-wins by client timestamp. This is simple and deterministic but not a collaborative merge; avoid editing the same record on two devices simultaneously.
- Import accepts MyLife export v1 JSON. Export emits the same versioned envelope. Attachment payloads are not yet synchronized to Firebase Storage.

## Notifications

The user must install the PWA on iOS Home Screen and grant notification permission. Each browser installation registers its own FCM token. Cloud Functions send scheduled reminders to the family's registered devices. Web Push delivery is best-effort; exact-time delivery is not guaranteed.

## Scriptable

Create a Scriptable token in Settings & portability. Store it in Scriptable Keychain and call the deployed `scriptableRead` HTTPS function with `Authorization: Bearer <token>`. Tokens expire after 90 days. While the one-time token is still displayed, use **Revoke this token** in the PWA settings if you need to invalidate it. A starter widget script is included at `apps/pwa/scripts/MyLifeQuickView.js`.

## Security notes

- Firebase client configuration is public by design; Firestore rules and Cloud Functions enforce access.
- Never add Admin SDK credentials to Vercel environment variables exposed to the browser.
- Anonymous Auth is convenient but browser storage deletion loses the identity. Add a recovery provider/linking flow before relying on it as the only identity recovery mechanism.
- App Check and rate limiting should be enabled before public rollout.
- Cloud Functions require a Firebase project on the Blaze plan for scheduled functions and outbound messaging. The Functions and PWA build are validated by GitHub Actions after the workflow is available on the base branch.

## Verify

```bash
npm run typecheck
cd apps/pwa/functions && npm install && npm run build
``

Run `npm run test:rules` and add callable-function integration tests before production use. Real iPhone notification delivery and four-device sync must be tested on your deployed Firebase project. Firestore is access-controlled and encrypted at rest by Google, but this PWA is not end-to-end encrypted; project administrators and privileged backend code can access stored records.