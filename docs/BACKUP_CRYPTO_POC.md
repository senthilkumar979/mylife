# Backup crypto / archive / Keychain / Files POC evidence

## Gate 1 waiver

Gate 1 (SQLite WAL snapshot) is **user-approved without physical iPhone evidence** for continuing Batch A. Simulator evidence remains recorded in `SQLITE_WAL_SNAPSHOT_POC.md`. Physical-device revalidation is still recommended before relying on production backups.

## Gate 2 — Crypto (0.2)

- Local Expo Modules API 1.0 package: `apps/mobile/modules/mylife-sodium` (autolinked via `nativeModulesDir`; not a `file:` package.json dependency, to avoid duplicate-module doctor false positives)
- JS imports use the module source path; native APIs via `requireNativeModule` from `expo` (not a direct `expo-modules-core` app dependency)
- Native dependency: vendored **Clibsodium.xcframework** from [swift-sodium 0.9.1](https://github.com/jedisct1/swift-sodium) (pinned upstream libsodium C API). CocoaPods `Sodium` was **not** used for the production path after Apple Silicon / static-framework linking failures.
- Exposed: Argon2id key derivation (`crypto_pwhash` / Argon2ID13), Secretstream encrypt/decrypt (single-message and chunked file APIs)
- Developer tool: More → Crypto POC (`CryptoPocScreen`, `__DEV__` only)
- Fixtures: module load, Argon2id key, Secretstream round trip, tampered AAD rejection, truncated ciphertext rejection, wrong passphrase rejection

### Simulator evidence (2026-12-18)

- Target: iPhone 18 Pro simulator
- Native build: `npx expo run:ios` succeeded with `MylifeSodium` + Clibsodium xcframework linked
- Memory note: interactive Argon2id ops/mem limits (`OPSLIMIT_INTERACTIVE` / `MEMLIMIT_INTERACTIVE`) used for v1 backups
- Physical iPhone Argon2id timing / memory pressure benchmarks remain outstanding

## Gate 3 — Archive format (0.3)

- Portable backup file: JSON envelope with magic `MYLIFEBAK`, versioned `manifest`, and base64 Secretstream ciphertext
- Manifest includes schema version, app version, createdAt, Argon2id parameters, Secretstream construction id
- Compression: `none` for v1 (payload is the SQLite snapshot bytes). `fflate` not adopted yet.
- Canonical AAD is the stable JSON serialization of the manifest crypto-relevant fields
- Malformed / incomplete archives are rejected by magic, manifest validation, decrypt authentication, and staging `PRAGMA integrity_check`

## Gate 4 / Keychain (0.4)

- Optional remembered passphrase via `expo-secure-store`
- Accessibility: `WHEN_UNLOCKED_THIS_DEVICE_ONLY`
- Explicit Remember checkbox and Forget action on Backup screen
- Passphrase is never written to SQLite or AsyncStorage

Reinstall / device restore: Keychain items with this-device-only accessibility do not migrate to a new device. Users must re-enter the passphrase after a fresh install unless iCloud Keychain migration policy is later changed deliberately.

## Gate 5 / Files (0.5)

- Export: write backup JSON to cache, share via `expo-sharing` (Files / iCloud Drive user-selected destination)
- Import: `expo-document-picker` with copy-to-cache
- Persistent security-scoped iCloud directory bookmarks: **deferred**; manual share/picker is the v1 path

## Production backup / restore (0.6)

- Create: WAL-safe `backupDatabaseAsync` snapshot → Secretstream file encrypt → share JSON backup
- Restore: pick file → confirm overwrite → validate manifest/KDF bounds → derive key → decrypt to staging → integrity + foreign-key + schema checks → SQLite backup API safety copy → SQLite backup API activation with rollback attempt. **This is not yet proven atomic across active app connections or process interruption**; it must not be described as production-safe.
- Entry point: More → Backup & restore

## Known implementation gaps (must not be treated as completed gates)

- Native Secretstream file encryption/decryption now reads and writes bounded chunks through `FileHandle`; this removes the native whole-file `Data(contentsOf:)` buffers. The change is not yet compiled or device-tested.
- The JSON envelope is still read and written as a whole string/base64 payload in JavaScript; overall backup creation and restore therefore remain proportional to archive size despite bounded native crypto buffers.
- Restore now verifies SQLite integrity, foreign-key relationships and manifest/schema consistency; it creates a WAL-aware safety copy and attempts activation/rollback with SQLite's backup API. This is safer than raw file replacement, but it is not an atomic transaction across the app's active database connections and still requires interruption/concurrency testing.
- The payload contains only the SQLite database; referenced attachments are not included.
- No independent checksum manifest, seven-successful-backup retention, daily background attempt, or app-launch recovery check is implemented.
- Manifest validation now checks required v1 fields, exact supported algorithms, salt length, schema/date metadata, and bounds Argon2id parameters before key derivation; regression tests and device verification remain required.

## Remaining physical-device checklist

- [ ] Run the expanded Crypto POC on a physical iPhone, including multi-chunk file round trip, empty stream and truncated-stream rejection
- [ ] Crypto POC fixtures on a physical iPhone
- [ ] Create + share encrypted backup on device Files / iCloud
- [ ] Restore round-trip with confirmation + safety DB present
- [ ] Remember / Forget passphrase across app relaunches
- [ ] Wrong passphrase / tampered file rejection UX
