# MyLife PWA

The PWA is a separate web companion under `apps/pwa`; the Expo app under `apps/mobile` remains unchanged. It supports two family members across multiple iPhone and Mac browser installations.

Production target: `https://life.mentorbridge.in/`

## Local development

```bash
cd apps/pwa
pnpm install
cp .env.example .env.local
pnpm dev
```

Use Node.js 24.12+ for production builds. Local Node 22 can run the app with an engines warning.

## Firebase setup and deployment

1. Create a Firebase project and register a Web App.
2. Enable Authentication > Sign-in method > Anonymous.
3. Enable Cloud Firestore and Cloud Messaging.
4. Add the Firebase web config and VAPID public key to `.env.local`. Do not commit live values.
5. Install Firebase CLI and authenticate: `npm install -g firebase-tools && firebase login`.
6. Select the project: `firebase use --add`.
7. Install/build Functions: `cd apps/pwa/functions && npm install && npm run build`.
8. From repository root run `firebase deploy --only firestore:rules,firestore:indexes,functions`.
9. Deploy the Next.js app to Vercel and add the same `NEXT_PUBLIC_FIREBASE_*` environment variables. There is no `vercel.json` in this repository; configure the Vercel project root as `apps/pwa`.

## App routes

Today, Tasks, Routines, Inbox, Goals, Reading, Finance, Notes, Journal, Reminders, Family, Settings. Old hash links such as `/#tasks` redirect to the matching route.

## Household pairing

- First device: create family workspace; it becomes member 1 and owner.
- On the same member's next device: generate a **Pair my other device** code and redeem it on the new device.
- For the second person: generate an **Invite family member** code and redeem it on their first device.
- Pairing codes expire in 10 minutes, are single-use, and redeem attempts are throttled.

## Data ownership and sync

- Personal records live under `members/{memberId}/records`.
- Shared records live under `families/{familyId}/records`.
- Family record updates keep the original `ownerId`.
- Dexie stores records locally first. Pending writes retry on reconnect and continue after a single failure.
- If two devices edit the same record, MyLife keeps both versions and asks which one to keep.
- Import accepts MyLife export v1 JSON after a preview. Duplicate IDs are skipped. Export also includes a versioned `pwa.familyRecords` block that v1 readers can ignore.

## Notifications

Install the PWA on iOS Home Screen and grant notification permission. Each browser installation registers its own FCM token. Web Push delivery is best-effort.

## Scriptable

Create a Scriptable token in Settings. Store it in Scriptable Keychain and call `scriptableRead` with `Authorization: Bearer <token>`.

## Identity recovery

Anonymous Auth is tied to this browser's storage. If that storage is cleared, this device cannot recover the cloud identity automatically. Pair again from another signed-in family device. Email/account linking is not enabled.

## Security notes

- Firebase client configuration is public by design; Firestore rules and Cloud Functions enforce access.
- Never add Admin SDK credentials to browser environment variables.
- Pairing redeem is throttled. Enable Firebase App Check before treating the PWA as publicly hardened.
- Cloud Functions require the Blaze plan.

## Verify

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:rules
cd functions && npm install && npm run build
```

Real iPhone notification delivery, Home Screen install, and four-device sync still need a physical-device pass.
