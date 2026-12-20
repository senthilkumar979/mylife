# MyLife PWA Architecture

## Product boundary

The PWA is isolated in `apps/pwa`. The existing Expo/SQLite application remains unchanged. This web companion intentionally adds a Firebase backend to support multi-device and two-member family sync; this is a scoped change to the original mobile v1 no-backend principle, not a change to the native app.

## Member and device identity

Firebase Anonymous Auth creates a stable UID per browser installation. Server-owned `users/{uid}` maps that installation to a member and family. Multiple UIDs can map to one member. A member can therefore use iPhone and Mac without creating duplicate member identities. The household has two member profiles; member invitation codes create a new member, while device pairing codes attach another installation to an existing member.

Pairing codes are eight characters, hashed before storage, expire in ten minutes, and are consumed transactionally once. Client code cannot write profile mappings, membership or pairing documents.

## Data scopes

- Personal: `members/{memberId}/records/{recordId}`; only the mapped member can read/write.
- Family: `families/{familyId}/records/{recordId}`; active family members can read/write.
- User identity mappings, family membership, device tokens, reminders and widget tokens are server-owned.
- Personal data is not automatically shared with the family.

## Local-first synchronization

Dexie/IndexedDB stores records locally before attempting a Firestore write. Reconnect triggers pending-write retries. Firestore snapshots refresh the local cache across devices. The first implementation uses deterministic last-write-wins based on client timestamps; this is not a CRDT and simultaneous edits to the same record can overwrite one another. A future revision should use server revisions and explicit conflict resolution.

## Notifications

Each installed PWA/browser installation registers a separate FCM Web Push token. Cloud Scheduler dispatches due reminders to all registered family devices. iOS requires Home Screen installation and explicit permission. Push delivery is best-effort. The scheduled dispatcher runs every minute; Firebase scheduled functions require billing-enabled Blaze plan.

## Scriptable widget endpoint

A callable function issues a random 256-bit bearer token, stores only its SHA-256 hash and expires it after 90 days. The HTTPS `scriptableRead` endpoint returns the authenticated member's personal records and family records. Store the token in Scriptable Keychain; never embed it directly in the script source. Revoke tokens by updating their server-side record.

## Portable data

The mobile app's `mylife-export` v1 JSON remains the interchange format. The PWA import validates the envelope and collection arrays and maps records into the local-first store. Export reconstructs the versioned envelope. Binary attachment content is not yet uploaded to Firebase Storage; the import/export implementation excludes attachments.

## Deployment and configuration

Firebase project provisioning, Auth provider enablement, Web App config, VAPID key, Blaze billing and Vercel environment configuration are external setup steps. No credentials or Firebase project identifiers are committed.

## Remaining production gates

- Expand Firestore rules coverage and add callable-function integration tests.
- Add identity recovery/linking (anonymous sessions can be lost when browser data is cleared).
- Add Firebase Storage for export attachments.
- Configure App Check, billing alerts, monitoring and scheduled function deployment.
- Validate four-device synchronization and iOS Web Push on physical devices.

## Implementation notes

The first PWA release intentionally supports the high-frequency Quick View entities (routines, quick tasks and quick captures) plus portable storage of the other v1 collections. Attachments and preferences are not yet synchronized to cloud storage. Device identity recovery is also still a production gate. The PWA is local-first at the browser layer, but Firebase remains the cross-device synchronization authority.


## Data confidentiality

Firestore access is restricted by Security Rules and Google encrypts stored data at rest, but this implementation is **not end-to-end encrypted**. Project administrators and privileged server code can access stored records. Do not store passwords, recovery secrets or other credentials in MyLife until a client-side encryption and key-recovery design is added.
