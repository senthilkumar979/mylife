# iCloud Drive Proof of Concept — Phase 1

**Status:** Engineering spike; not enabled in the production backup flow.  
**Decision:** Keep SQLite local and treat iCloud as a destination for verified, encrypted backup archives only. Do not sync the live SQLite database.

## Why this spike is isolated

The current v1 backup implementation writes verified encrypted archives to app-local `Documents/MyLifeBackups`. The app can export an archive through the iOS share sheet, but cannot confirm that the user saved it to Files or that iCloud finished uploading it.

This spike must prove the native iCloud Documents path on a signed physical iPhone before any production backup destination changes. The existing local seven-day retention and restore path must remain untouched until all gates below pass.

## Phase 1 objective

Prove that the signed MyLife app can:

1. Resolve its app-owned iCloud ubiquity container.
2. Distinguish an unavailable iCloud account/container from a usable container.
3. Create a small, non-sensitive probe file in a dedicated POC directory using coordinated file operations.
4. Read iCloud resource metadata without treating local file existence as upload completion.
5. Observe upload-in-progress, uploaded, and upload-error states.
6. Read the same probe file from a second signed device using the same Apple Account.

No real backup archives, user data, passphrases, SQLite files, or attachments are used in this phase.

## Proposed destination

Use an app-owned iCloud Documents ubiquity container, provisioned for the production bundle identifier:

```text
iCloud.in.mentorbridge.mylife
```

This identifier is a proposal, not proof that the container exists or is enabled in the Apple Developer account. Confirm/create it in the Apple Developer account and enable **iCloud Documents** for the MyLife app identifier before adding the entitlement to a distributable build.

Use a namespaced test directory such as:

```text
Documents/MyLife-iCloud-POC/
```

Do not use the user's arbitrary Files folder or security-scoped bookmarks in this first spike. Those are a separate access model and are not needed for an app-owned container.

## Native implementation design

Implement a small local Expo native module (Swift) with a narrow API:

- `getContainerStatus(containerIdentifier)`: return availability and the resolved container URL (never expose it to product UI or logs).
- `writeProbe(containerIdentifier, fileName, contents)`: validate a fixed, safe filename; write only a generated probe payload; use `NSFileCoordinator` for the iCloud destination write.
- `getProbeStatus(containerIdentifier, fileName)`: read `URLResourceValues` for `isUbiquitousItem`, `ubiquitousItemIsUploading`, `ubiquitousItemIsUploaded`, and `ubiquitousItemUploadingError`.
- `readProbe(containerIdentifier, fileName)`: coordinate the read and return the probe contents for the second-device test.

The JavaScript wrapper must expose typed result states, not raw Foundation objects. Do not log full URLs, user data, or error payloads that may contain paths.

### Upload-state rules

- Container URL available: **container available**, not “backed up”.
- Probe file exists locally: **file written**, not “uploaded”.
- `ubiquitousItemIsUploading == true`: **uploading**.
- `ubiquitousItemIsUploaded == true`: **uploaded** for that file according to the platform resource value.
- Uploading error present: **upload failed** with a sanitized diagnostic.
- Missing/unsupported resource values: **status unknown**. Never infer success.

Apple specifically warns against polling the uploaded resource key from inside a coordinated read accessor while waiting for upload completion. Use metadata-query or file-presenter notifications for asynchronous status observation; a one-off status read is diagnostic only.

## Provisioning and signing prerequisites

1. Confirm the Apple Developer Team used for MyLife signing.
2. Register or confirm the iCloud container identifier above.
3. Enable **iCloud Documents** for the MyLife App ID and associate the container.
4. Add the iCloud Documents entitlement to the MyLife app target only (not the WidgetKit extension).
5. Regenerate/update the provisioning profile and verify the signed app's entitlements.
6. Install the same build on two physical iPhones signed into the same Apple Account with iCloud Drive enabled.

Do not commit a guessed container entitlement before the container is provisioned. Do not enable CloudKit; this spike uses iCloud Documents, not a CloudKit database.

## Test matrix and acceptance gates

| Test | Expected evidence | Gate |
|---|---|---|
| iCloud Drive disabled / signed out | Container unavailable; actionable diagnostic | Required |
| Valid signed build, iCloud Drive enabled | Container URL resolves | Required |
| Coordinated probe write | File appears in app-owned iCloud Documents folder | Required |
| Airplane mode during write | No false uploaded state; retry/recovery behaviour documented | Required |
| Network restored | Upload state eventually reports uploaded or a surfaced error | Required |
| Second device | Same probe file becomes available and contents match | Required |
| App restart | Probe remains discoverable; status is re-read | Required |
| Container unavailable during app launch | App and local backup flow continue normally | Required |

Record iOS version, device model, build number, iCloud account state (without account identifiers), timestamps, and observed resource-value transitions. Capture sanitized logs/screenshots.

## Explicit non-goals

- Changing the production daily backup destination.
- Uploading real encrypted archives.
- Cloud retention, deletion, conflict resolution, or restore.
- Background upload guarantees or exact-time scheduling.
- Syncing SQLite, attachments, or app data directly.
- A user-facing iCloud settings screen.

## Exit criteria

Phase 1 is complete only when all required tests pass on physical devices and the signed app's entitlements are verified. Simulator success, a local file write, or container URL resolution alone is insufficient.

If this phase passes, Phase 2 can test copying one already-verified encrypted archive into the app-owned container and verifying upload completion. Production backup integration remains a separate decision and PR.
