# MyLife backup foundation — executable POC plan

**Status:** Secretstream format direction approved by the user; native/browser packages and production implementation remain unapproved pending POC validation.  
**Target:** Expo SDK 58 / React Native 0.88 / iOS physical device.  
**Principle:** Prove each native seam independently before implementing production backup or restore.

## 1. Decisions that are already approved

- Local SQLite database remains the source of truth.
- Backup archives are encrypted with a user-managed passphrase.
- Passphrase key derivation uses Argon2id and produces a 256-bit key.
- The selected encryption family is XChaCha20-Poly1305, using libsodium Secretstream for authenticated streaming.
- Passphrase recovery is intentionally impossible if the passphrase is lost.
- Optional remembered passphrase is Keychain-only, with an explicit Forget action.
- No backend, account system, cloud database or automatic cloud sync is introduced.

## 2. Decisions that are NOT approved

- No native crypto package is approved; the Secretstream wire-format direction is approved.
- No ZIP/archive/compression package is approved.
- No browser crypto implementation is approved.
- No persistent iCloud Drive folder-access implementation is approved.
- No Keychain migration/device-only policy is approved.
- Secretstream is the user-approved preferred streaming format. One-shot XChaCha20-Poly1305 is retained only as a fallback if Secretstream fails the compatibility, security, or reliability gates. Any fallback requires a documented decision and a distinct format version.
- No production backup, restore, retention or scheduled-backup code may begin until the POC gates pass.

## 3. POC environment and baseline

On the Mac:
1. Check out the merged main branch and confirm the repository is clean.
2. Install Node using the project's chosen version policy.
3. Run `npm install` from the repository root.
4. Install SDK-compatible native packages with `npx expo install`, not arbitrary latest versions.
5. Run `npx expo-doctor` and `npm run typecheck`.
6. Create an iOS development build; do not use Expo Go for native-module validation.
7. Record exact package versions, Xcode version, iOS version, device model and build settings in the POC report.

**Gate 0:** Baseline app builds, opens on a physical iPhone, and typechecks. Fix baseline failures before testing crypto or backup libraries.

## 4. SQLite WAL-safe snapshot

Candidate API: Expo SDK 58 `SQLite.backupDatabaseAsync()`.

Test:
1. Create a source DB and confirm WAL mode.
2. Insert known committed rows.
3. Run concurrent writes while snapshotting to a separate destination DB.
4. Close/reopen both connections.
5. Run `PRAGMA integrity_check` on the snapshot.
6. Verify all rows committed before the snapshot boundary are present; no partially committed rows appear.
7. Verify the source database remains writable.
8. Repeat after app background/foreground and simulated interruption.

**Gate 1:** Snapshot is integrity-valid, consistent, and source remains healthy across repeated physical-device tests.

## 5. Crypto package comparison

Test candidates independently; do not combine dependencies prematurely.

### Candidate A — react-native-quick-crypto 1.x
- Confirm exact pinned release and peer dependencies.
- Confirm RN 0.88 / Nitro Modules requirement.
- Confirm Expo config plugin and prebuild output.
- Verify sodium-enabled build configuration is present for XChaCha support on iOS (and Android only if Android support is later in scope).
- Verify asynchronous Argon2id API; do not run synchronous KDF on the UI thread.
- Verify the official Secretstream API, header, message framing, per-message authentication, AAD semantics, final tag and rekey behaviour.
- Do not assume browser WebCrypto provides XChaCha20-Poly1305.

### Candidate B — serenity-kit/react-native-libsodium
- Confirm exact pinned release, Expo plugin, native build support and New Architecture support.
- Verify native Argon2id `crypto_pwhash` availability and supported parameters.
- Verify XChaCha20-Poly1305 AEAD API and AAD semantics.
- Verify Secretstream is actually exposed in the exact pinned package release; do not infer it from the libsodium upstream API.

### Candidate C — sodium-friends/react-native-libsodium
- Treat as a separate project from serenity-kit.
- Verify maintenance/release activity, source provenance, build reproducibility and supported React Native architecture.
- Verify Expo SDK 58 / RN 0.88 / New Architecture compatibility.
- Verify Argon2id and Secretstream bindings, buffer ownership and zeroization.
- Do not approve solely because its README lists the required methods.

For each candidate:
1. Produce a minimal iOS development build.
2. Run independent known-answer Argon2id fixtures.
3. Run XChaCha encrypt/decrypt fixtures with AAD.
4. Verify tampered header, AAD and ciphertext fail.
5. Benchmark on the oldest supported iPhone; record duration, peak memory and UI responsiveness.
6. Review dependency maintenance, security advisories, native transitive dependencies and licensing.

**Gate 2:** One candidate passes the exact crypto fixture suite and physical-device performance/security review. If none pass, stop and evaluate a small maintained Expo native module around upstream libsodium; do not write cryptographic primitives.

## 6. Archive and bounded-memory processing

Candidate: fflate 0.8.x, not approved.

Test:
- Streaming compression and decompression in React Native without assuming browser worker APIs exist.
- ZIP64 behaviour if supported backup sizes require it.
- Bounded memory on representative large backup data.
- CRC, central-directory and end-of-archive validation.
- Reject path traversal, absolute paths, duplicate normalized paths, unsupported compression methods and inconsistent sizes.
- Enforce strict per-entry and total decompressed-size limits; defend against decompression bombs.
- Test truncation inside local headers, file data, data descriptors, central directory, ZIP64 records and end record.

Do not use fflate streaming `Unzip` alone as archive-completeness validation; it scans local headers and may behave as recovery mode.

**Gate 3:** Native archive round trip is bounded-memory and all malformed/truncated/oversized fixtures are rejected. Browser parser behaviour is separately validated.

## 7. Encryption format decision gate

The user has approved libsodium `crypto_secretstream_xchacha20poly1305` as the preferred versioned streaming format. One-shot XChaCha20-Poly1305 remains a fallback only if Secretstream fails a required gate. Secretstream:
- Authenticates each ordered message.
- Requires a valid final tag to establish stream completion.
- Supports authenticated additional data and automatic rekeying.
- Uses a stream header generated by `init_push`, which is required by `init_pull`.

Before production implementation, prove:
1. A maintained native RN binding exposes the official Secretstream API.
2. The same format is available in a maintained browser implementation.
3. Native-to-browser and browser-to-native test vectors pass.
4. Tampering, reordering, duplication, truncation, missing final tag and trailing bytes are rejected.
5. No restore data is committed until the final authenticated message and archive validation pass.
6. Memory use is bounded on the oldest supported iPhone.

**Gate 4:** The approved Secretstream format passes native/browser fixtures, integrity/failure tests and bounded-memory tests. If it fails, stop and present evidence before proposing the one-shot fallback; do not silently switch formats.

## 8. Keychain remembered-passphrase POC

Compare:
- Expo SecureStore using a documented accessibility option, accepting its migration semantics; or
- a reviewed native Keychain adapter if non-migrating/device-only storage is a hard requirement.

Test:
- after first unlock;
- while locked;
- after reboot before first unlock;
- during background execution;
- app reinstall with same bundle ID;
- explicit Forget action and verified deletion.

Never store the passphrase in SQLite, AsyncStorage, files, App Group defaults, logs or analytics. Do not treat app uninstall as reliable secret deletion.

**Gate 5:** Explicit product policy selected and physical-device behaviour documented. If background retrieval is unreliable, require foreground passphrase entry and do not claim unattended encrypted backup.

## 9. iCloud Drive directory access POC

Investigate a small native iOS module for:
- user-selected directory;
- security-scoped bookmark persistence and resolution;
- stale/revoked bookmark handling;
- correct start/stop access;
- coordinated writes;
- temporary-file write, verification and final replacement;
- offline File Provider behaviour;
- app relaunch and device reboot.

Test a repeated write to a user-selected iCloud Drive folder and verify that local write success is not misrepresented as completed iCloud synchronization.

Fallback: explicit user-initiated export via Files/share sheet. If durable folder permission cannot be made reliable, defer unattended daily folder backup.

**Gate 6:** Persistent access and coordinated writes work on physical device across relaunch/reboot, or the product explicitly adopts the manual-export fallback.

## 10. End-to-end archive fixtures

Use deterministic test-only values from an independent reference implementation. Never reuse fixed salts/nonces in production.

Fixtures must cover:
- native encrypt -> native decrypt;
- native encrypt -> browser decrypt;
- browser encrypt -> native decrypt;
- wrong passphrase;
- altered header/AAD/ciphertext;
- unsupported format version;
- excessive KDF parameters rejected before KDF work;
- truncated stream, missing/invalid final tag, trailing bytes after final, reordered/duplicated chunks;
- malformed ZIP, path traversal, duplicate paths and decompression limits.

No plaintext may be exposed to the active database or restore destination until authentication and all archive checks pass. Restore into staging, validate, then activate atomically with rollback protection.

## 11. Completion criteria

The backup foundation is not complete until:
- Gate 0 through Gate 6 have documented evidence.
- The user-approved Secretstream archive format is versioned and has cross-platform fixtures.
- A full backup/restore round trip succeeds on a physical iPhone.
- Restore failure leaves the existing database unchanged.
- Wrong passphrase and tampered archive fail safely.
- Memory usage is bounded for the agreed maximum backup size.
- iCloud local-write and remote-sync status are shown separately.
- The implementation plan distinguishes research, POC validation and production implementation.

## 12. Explicit non-goals during this POC

- Routine & Reminders feature work.
- WidgetKit/App Group implementation.
- Automatic daily scheduling and retention.
- Production backup UI.
- Bank sync, backend, accounts or cloud database.
- Android support unless separately approved.
- Browser write/sync; initial web companion remains explicit import/read-only.
