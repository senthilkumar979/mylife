# Backup crypto / archive / Keychain / Files POC evidence

## Gate 1 waiver

Gate 1 (SQLite WAL snapshot) is **user-approved without physical iPhone evidence** for continuing Batch A. Simulator evidence remains recorded in `SQLITE_WAL_SNAPSHOT_POC.md`. Physical-device revalidation is still recommended before relying on production backups.

## Gate 2 — Crypto (0.2)

- Local Expo Modules API 1.0 package: `apps/mobile/modules/mylife-sodium` (autolinked via `nativeModulesDir`; not a `file:` package.json dependency, to avoid duplicate-module doctor false positives)
- JS imports use the module source path; native APIs via `requireNativeModule` from `expo` (not a direct `expo-modules-core` app dependency)
- Native dependency: vendored **Clibsodium.xcframework** from [swift-sodium 0.9.1](https://github.com/jedisct1/swift-sodium) (pinned upstream libsodium C API). CocoaPods `Sodium` was **not** used for the production path after Apple Silicon / static-framework linking failures.
- Exposed: Argon2id key derivation (`crypto_pwhash` / Argon2ID13), Secretstream encrypt/decrypt (single-message and chunked file APIs)
- Developer tool: More → Crypto POC (`CryptoPocScreen`, `__DEV__` only)
- Fixtures: module load, Argon2id key, Secretstream round trip, tampered AAD rejection, truncated ciphertext rejection, wrong passphrase rejection, multi-chunk file-stream round trip, empty-stream FINAL-tag round trip, file-stream wrong-passphrase rejection with plaintext staging cleanup, tampered file-ciphertext rejection with plaintext staging cleanup

### Simulator evidence (2026-12-18)

- Target: iPhone 18 Pro simulator
- Native build: `npx expo run:ios` succeeded with `MylifeSodium` + Clibsodium xcframework linked
- Memory note: interactive Argon2id ops/mem limits (`OPSLIMIT_INTERACTIVE` / `MEMLIMIT_INTERACTIVE`) used for v1 backups
- Physical iPhone Argon2id timing / memory pressure benchmarks remain outstanding

## Gate 3 — Archive format (0.3)

- Legacy v1 backup: JSON envelope with magic `MYLIFEBAK`, versioned `manifest`, and base64 Secretstream ciphertext (import compatibility only).
- Draft v2 backup: binary `.mylife` container with a bounded cleartext KDF/crypto header and Secretstream ciphertext; the full database-only manifest is inside the encrypted stream.
- Draft v3 backup: retains the v2 outer container and adds a checksummed database plus referenced book-cover files inside the encrypted payload.
- Manifest includes schema version, app version, createdAt, Argon2id parameters, Secretstream construction id
- Compression: `none` in v1 and draft v2; compression/archive dependencies have not been approved.
- v1 canonical AAD remains supported for legacy JSON restore. v2 canonical AAD authenticates the exact versioned binary envelope header.
- Malformed / incomplete archives are rejected by magic, manifest validation, decrypt authentication, and staging `PRAGMA integrity_check`

## Gate 4 / Keychain (0.4)

- Optional remembered passphrase via `expo-secure-store`
- Accessibility: `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (this-device-only; available after the first unlock following reboot, including while subsequently locked — required for typical BGTask windows). Not available after reboot until the user unlocks once.
- Explicit Remember checkbox and Forget action on Backup screen
- Passphrase is never written to SQLite or AsyncStorage
- Keychain read failures are classified separately from a missing passphrase (`unavailable` vs `missing`)

Reinstall / device restore: Keychain items with this-device-only accessibility do not migrate to a new device. Users must re-enter the passphrase after a fresh install unless iCloud Keychain migration policy is later changed deliberately.

## Gate 5 / Files (0.5)

- Legacy v1 export wrote JSON; draft v2 export streams a binary `.mylife` container through native file handles and shares it via `expo-sharing`.
- Import: `expo-document-picker` with copy-to-cache
- Persistent security-scoped iCloud directory bookmarks: **deferred**; manual share/picker is the v1 path

## Production backup / restore (0.6)

- Create (draft v3): WAL-safe SQLite snapshot → referenced book-cover inventory and SHA-256 metadata → native bounded-memory payload framing → Secretstream file encryption → binary `.mylife` container → archive read-back and checksum verification. v1 JSON and v2 binary restore remain supported.
- Restore: pick file → confirm overwrite → validate manifest/KDF bounds → derive key → decrypt to staging → integrity + foreign-key + schema checks → SQLite backup API safety copy → SQLite backup API activation with rollback attempt. **This is not yet proven atomic across active app connections or process interruption**; it must not be described as production-safe.
- Entry point: More → Backup & restore

## Known implementation gaps (must not be treated as completed gates)

- Native Secretstream and v2 container framing use bounded `FileHandle` reads/writes. Draft v3 adds CryptoKit SHA-256 and attachment payload framing; those new v3 methods have not yet been compiled or device-tested.
- New v2/v3 create/restore paths no longer materialize the full database or ciphertext as a JavaScript string/base64 value. Native file framing and Secretstream process bounded chunks. Legacy v1 JSON import still uses whole-file JSON/base64 reads by design for backward compatibility.
- Restore now verifies SQLite integrity, foreign-key relationships and manifest/schema consistency; it creates a WAL-aware safety copy and attempts activation/rollback with SQLite's backup API. This is safer than raw file replacement, but it is not an atomic transaction across the app's active database connections and still requires interruption/concurrency testing.
- Draft v3 includes the SQLite snapshot and all referenced `books.cover_path` book covers. Every included file has a byte count and SHA-256 digest verified during pack and extract.
- Seven distinct successful local-date slots are retained for daily backups; failed attempts never enter history. Independent checksum manifests beyond the encrypted archive are not used.
- Daily background attempt (Expo BackgroundTask, 24h minimum interval) plus app-launch/foreground fallback are implemented; iOS may defer or skip BGTask windows. Info.plist includes `UIBackgroundModes`/`processing` and `BGTaskSchedulerPermittedIdentifiers` for `com.expo.modules.backgroundtask.processing`.
- Manifest validation checks exact supported fields/algorithms, salt length, schema/date metadata, v3 attachment paths/count/size bounds, and Argon2id parameters before key derivation; native digest checks and device verification remain required.

## Remaining physical-device checklist

- [ ] Run the expanded Crypto POC on a physical iPhone, including multi-chunk file round trip, empty stream, wrong file passphrase, tampered file ciphertext, and truncated-stream rejection
- [ ] Crypto POC fixtures on a physical iPhone
- [ ] Create + share encrypted backup on device Files / iCloud
- [ ] Restore round-trip with confirmation + safety DB present
- [ ] Remember / Forget passphrase across app relaunches
- [ ] Wrong passphrase / tampered file rejection UX
- [ ] Verify failed restore leaves the existing database and book covers unchanged (real backup archive; physical device)


## Draft v2/v3 binary container work (not device-validated)

- Outer framing: 9-byte `MYLIFEBAK` magic, 4-byte big-endian header length, bounded JSON envelope header, then the Secretstream file bytes. Header length is capped at 16 KiB before parsing.
- Encrypted payload framing: 4-byte big-endian manifest length, manifest JSON, then the raw SQLite snapshot. Manifest length is capped at 64 KiB.
- Header KDF/crypto metadata is authenticated as Secretstream AAD; the full manifest remains encrypted.
- Native prepend/extract/pack/unpack operations copy in 1 MiB chunks and do not load the database or archive into JavaScript memory.
- v1 JSON and v2 binary restore remain supported. v3 attachment payload framing is not production-ready until Swift compiles and device fixtures pass.


## Draft v3 attachment payload

- The encrypted payload starts with a length-prefixed manifest, then a 64-bit length and bytes for the SQLite snapshot, followed by each referenced book cover in manifest order.
- The manifest contains the database SHA-256/size and an ordered attachment list with relative path, SHA-256 and size.
- SHA-256 is computed and checked incrementally in native code while packing and extracting; no complete database or attachment is loaded into JavaScript memory.
- Limits: 1,000 attachments, 12 MiB per attachment, 512 MiB total attachment bytes. Only book-cover relative paths matching the app's generated path convention are accepted.
- v1 JSON and v2 binary formats remain importable. v3 has no compression and does not yet include any future attachment types beyond book covers.
