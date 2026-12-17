# Backup and Restore Technical Feasibility Spike

**Status:** Documentation research complete; runtime proof of concept pending  
**Date:** 2026-12-17  
**Scope:** iOS v1 encrypted manual backup and restore foundation

## Executive conclusion

The proposed architecture remains feasible with Expo SDK 58, but three platform seams still require a physical-iPhone proof of concept before implementation:

1. Repeatable access to a user-selected iCloud Drive folder for unattended writes.
2. Native Argon2id support and realistic KDF performance through the selected libsodium binding.
3. Keychain access to an opt-in remembered passphrase during background execution.

The SQLite snapshot API is better supported than originally assumed: Expo SDK 58 documents `SQLite.backupDatabaseAsync()`. This removes the need to immediately design a custom SQLite bridge, but does not replace runtime validation of WAL consistency and snapshot integrity.

No production backup code is implemented by this spike.

## 1. SQLite snapshot

### Finding

Expo SDK 58's `expo-sqlite` API documents:

```ts
SQLite.backupDatabaseAsync({
  sourceDatabase,
  sourceDatabaseName,
  destDatabase,
  destDatabaseName,
});
```

It backs up one database into another database. This provides a direct candidate for a WAL-safe snapshot using a temporary destination database connection/file.

Official reference: https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/

### Decision

- Use the documented `SQLite.backupDatabaseAsync()` as the first POC candidate.
- Do not copy the live `.db` file with ordinary filesystem APIs.
- Create the destination database in an app-controlled staging location.
- Run `PRAGMA integrity_check` on the destination snapshot.
- Test while the source database is in WAL mode and writes are occurring.
- Verify that the backup includes committed data and that the source remains usable.
- Confirm the exact API signature and behavior against the installed SDK 58 package, not just latest-version docs.

**Status:** API identified; physical-device/WAL test pending.

## 2. iCloud Drive / Files destination

### Finding

Expo DocumentPicker documents file selection and optional copying to the app cache. Its public API is not, by itself, a documented persistent directory-bookmark workflow for repeated unattended writes.

Apple's document-provider API supports selecting a directory and returning a security-scoped URL. Apple documents saving a bookmark for that URL so the app can access the directory again after relaunch.

References:
- https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/
- https://developer.apple.com/documentation/uikit/providing-access-to-directories

### Decision

For v1, do not claim that a normal Expo file-picker URI is a durable background-write permission.

POC options, in preferred order:
1. A small iOS native module that selects a directory, persists a security-scoped bookmark, resolves it on later launches, and performs coordinated file writes.
2. If the native directory workflow proves too costly or unreliable, start with explicit user-initiated export of each archive through the iOS document picker/share sheet. In that fallback, automatic daily backup to the chosen folder is out of scope until a reliable destination strategy exists.

The native module must:
- Start and stop security-scoped resource access correctly.
- Handle stale bookmarks and revoked permissions.
- Use coordinated writes appropriate for File Provider / iCloud Drive locations.
- Write to a temporary file, verify it, then replace/move to the final name where supported.
- Report local write success separately from iCloud upload/sync completion.

**Status:** Native directory bookmark approach required for reliable recurring folder writes; POC pending.

## 3. Encryption and libsodium

### Finding

The `react-native-libsodium` project documents:
- iOS, Android, and web support.
- Expo config-plugin installation for development builds.
- XChaCha20-Poly1305 AEAD encrypt/decrypt exports.
- A subset of libsodium functionality only; not every libsodium-wrappers function is implemented.

Reference: https://github.com/serenity-kit/react-native-libsodium

This is promising for the selected AEAD and cross-platform portability, but package-level platform support does not prove that the exact native password-hashing API and Argon2id parameters required by MyLife are exposed and correctly implemented.

### Decision

- Treat `react-native-libsodium` as the leading candidate, not an approved dependency yet.
- POC must compile and run in an Expo SDK 58 development build on a physical iPhone.
- Verify native availability of `crypto_pwhash`, the Argon2id algorithm selection/default, salt handling, output length, and configurable operation/memory limits.
- Verify `crypto_aead_xchacha20poly1305_ietf_encrypt/decrypt` and AAD handling.
- Run known-answer / cross-implementation test vectors against libsodium on web.
- Benchmark realistic Argon2id parameters on supported iPhones; store KDF parameters per archive and reject out-of-policy values before KDF execution.
- If the binding does not expose the required native Argon2id surface, do not silently substitute a different KDF. Evaluate a maintained native libsodium bridge or a small custom Expo module wrapping upstream libsodium.

**Status:** AEAD surface appears exposed; native Argon2id API and performance require POC.

## 4. Passphrase storage in Keychain

### Finding

Expo SecureStore stores iOS values in Keychain. SDK 58 documents:
- `AFTER_FIRST_UNLOCK`: available after the first unlock following device restart; may be accessible while the phone is subsequently locked.
- `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: same unlock behaviour, but the item is not migrated to another device during backup restore. Expo marks this constant deprecated and recommends `AFTER_FIRST_UNLOCK`.
- Keychain items may persist after app uninstall and reinstall with the same bundle ID. Uninstall must not be treated as a reliable secret-erasure mechanism.

Official reference: https://docs.expo.dev/versions/v58.0.0/sdk/securestore/

### Decision

- Do not silently claim that the standard SecureStore `AFTER_FIRST_UNLOCK` option is device-only or non-migrating.
- Before implementation, choose explicitly between:
  1. Expo SecureStore `AFTER_FIRST_UNLOCK`, accepting and documenting the platform's Keychain migration semantics; or
  2. A small native Keychain adapter using a verified device-only accessibility policy, if non-migration is a hard requirement. Review the current Apple/Expo deprecation guidance before selecting this route.
- The passphrase remains an optional convenience only. If secure background retrieval cannot be validated, skip unattended encrypted backup and require foreground passphrase entry.
- Test after first unlock, while locked, after reboot before first unlock, after app reinstall with the same bundle ID, and during an actual iOS background execution window.
- Provide an explicit in-app **Forget remembered passphrase** action that deletes the Keychain item and verifies deletion. Explain that uninstalling the app is not a substitute for this action.
- Never store the passphrase in SQLite, AsyncStorage, files, App Group defaults, logs, or analytics.

**Status:** SecureStore Keychain API exists; migration semantics, deletion behaviour, and background retrieval require physical-device validation. Device-only semantics are not yet selected.

## 5. Compression and archive packaging

No library is selected by this spike.

Selection criteria:
- Maintained and auditable.
- Works in Expo SDK 58 native runtime.
- Streaming or bounded-memory processing for large attachments.
- Deterministic entry paths; rejects path traversal and duplicate paths.
- Supports verification before restore activation.
- Compatible with browser-side decryption/import where practical.

The archive pipeline remains: logical files -> compression -> encrypted envelope. Avoid loading the entire database plus all attachments into JS memory in one operation.

**Status:** Selection pending; benchmark with representative backup sizes.

## 6. Recommended POC sequence

1. Install SDK-compatible Expo SQLite and SecureStore versions using `npx expo install`.
2. Build a minimal source database in WAL mode and write test records while snapshotting to a second database using `backupDatabaseAsync()`.
3. Validate snapshot integrity and expected committed rows after closing/reopening both connections.
4. Build a dev-client iOS POC for libsodium; test Argon2id derivation and XChaCha20-Poly1305 encrypt/decrypt with AAD.
5. Cross-check a test archive on web using the same libsodium format.
6. Test Keychain retrieval across lock/reboot/background states.
7. Test a native iOS directory picker/bookmark and repeated writes to an iCloud Drive folder, including revoked/stale access and offline provider conditions.
8. Only after these pass, choose the archive/compression library and implement encrypted manual backup/restore.

## 7. Explicit non-goals for this spike

- No automatic scheduling implementation.
- No retention implementation.
- No widget/App Group implementation.
- No backup UI.
- No database feature modules.
- No production cryptographic code.

## 8. Sources

- Expo SDK 58 SQLite: https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/
- Expo SDK 58 DocumentPicker: https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/
- Expo SDK 58 SecureStore: https://docs.expo.dev/versions/v58.0.0/sdk/securestore/
- Apple directory access and security-scoped bookmarks: https://developer.apple.com/documentation/uikit/providing-access-to-directories
- Apple Keychain accessibility: https://developer.apple.com/documentation/security/restricting-keychain-item-accessibility
- react-native-libsodium: https://github.com/serenity-kit/react-native-libsodium


## 9. Updated cryptography candidate review — 2026-12-17

### Candidate: `react-native-quick-crypto` 1.x

A newer candidate deserves a focused comparison against `react-native-libsodium`.

The current 1.x line uses Nitro Modules and targets React Native's New Architecture. Its published compatibility notes require React Native 0.75 or newer; the current package documentation specifically states that React Native 0.88 requires `react-native-nitro-modules` 0.36 or newer. The Expo installation path documents `expo install react-native-quick-crypto` followed by prebuild.

Its 1.x implementation-coverage document currently lists:
- Argon2id for WebCrypto `subtle.deriveBits` and `subtle.deriveKey`.
- XChaCha20-Poly1305 as an extended cipher with 32-byte key, 24-byte nonce, 16-byte tag, and AAD support.
- XChaCha support requires `SODIUM_ENABLED=1` on both iOS and Android.

This is a promising fit for the already-approved Argon2id + XChaCha20-Poly1305 envelope and potentially a simpler route to one native crypto dependency. However, coverage documentation is not proof of our exact package/runtime combination. The published 0.x package documentation is a different architecture line; evaluate and pin a verified 1.x release rather than accidentally installing an older 0.x version.

References:
- Package and React Native / Expo installation guidance: https://www.npmjs.com/package/react-native-quick-crypto
- 1.x compatibility and releases: https://margelo.github.io/react-native-quick-crypto/docs/introduction/releases
- 1.x implementation coverage: https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md

### POC requirements before dependency approval

1. Pin an exact 1.x release and inspect its package metadata, peer dependencies, Nitro requirements, and Expo config plugin behavior.
2. Confirm Expo SDK 58 prebuild produces a successful iOS development build with the repository's React Native 0.88 and New Architecture configuration.
3. Confirm `SODIUM_ENABLED=1` is actually set in the generated iOS native build; do not infer this from API coverage.
4. Derive a 32-byte key with Argon2id using an explicit, versioned parameter set and random salt. Verify known-answer test vectors against an independent libsodium implementation.
5. Encrypt/decrypt using XChaCha20-Poly1305 with a 24-byte random nonce and authenticated header bytes as AAD. Verify tamper rejection and cross-implementation interoperability.
6. Confirm the same serialized envelope can be decrypted in a browser using a maintained compatible implementation. Do not assume RN Quick Crypto itself is the browser implementation.
7. Benchmark Argon2id on the oldest supported physical iPhone and measure peak memory, responsiveness, and failure behaviour under memory pressure.
8. Review dependency maintenance, release cadence, transitive native dependencies, and security advisories before approval.

### Current decision

- Keep `react-native-libsodium` as a candidate, not an approved dependency.
- Add `react-native-quick-crypto` 1.x as a second candidate and test it first because its published 1.x coverage explicitly lists both required primitives.
- Do not change the archive format or cryptographic decision. The approved format remains Argon2id + XChaCha20-Poly1305.
- No crypto dependency is approved until the native and browser test vectors pass.

**Status:** Research candidate only; no installation, native build, benchmark, or cryptographic runtime test has been performed.

## 10. Keychain policy clarification

The Expo SecureStore option `AFTER_FIRST_UNLOCK` does not establish a device-only / non-migrating policy. Expo SDK 58 marks `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` deprecated. Therefore, the POC checklist must not assume device-only semantics as a guaranteed requirement.

The product decision remains explicit: either accept and document the migration semantics of the supported SecureStore accessibility option, or build and review a native Keychain adapter if non-migration is a hard product requirement. In both cases, test actual background retrieval and provide the explicit Forget remembered passphrase action. Do not describe uninstall as secret deletion.


### Additional API and Expo integration details

The current RNQC Argon2 API reference documents both:
- Asynchronous `argon2('argon2id', parameters, callback)`, with explicit passphrase, salt, memory cost, time cost, parallelism, and hash length.
- `argon2Sync()`, which returns a Buffer but blocks the JavaScript thread. MyLife must use the asynchronous API for any UI-facing derivation; synchronous derivation is not acceptable on the UI thread.

The documented example uses a 16-byte salt, 64 MiB memory cost, 3 passes, parallelism 4, and 32-byte output. These are example values only, not final MyLife parameters. Benchmark and choose the policy on the oldest supported iPhone, then persist the exact parameters in the archive header.

The documented Expo integration is:
- Install through `npx expo install react-native-quick-crypto`.
- Add `react-native-quick-crypto` to the Expo config plugin list.
- Run `npx expo prebuild`; this native dependency does not work in Expo Go.
- For RN 0.88, install/use `react-native-nitro-modules` 0.36 or newer; 0.35.x is documented as failing native binding installation.

For XChaCha20-Poly1305, RNQC's coverage document explicitly requires `SODIUM_ENABLED=1` on iOS and Android. Its setup page separately documents the environment setup for the XSalsa cipher family; do not assume that merely adding the Expo config plugin enables sodium support. Confirm the generated iOS Pod build receives the environment variable before `pod install`, and confirm the Android Gradle property/build path in the actual Expo prebuild output.

References:
- RNQC Argon2 API: https://margelo.github.io/react-native-quick-crypto/docs/api/argon2
- RNQC Expo setup: https://margelo.github.io/react-native-quick-crypto/docs/introduction/complete-setup
- RNQC 1.x implementation coverage: https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md

**Implementation consequence:** Use the asynchronous Argon2id API; test Expo prebuild and the sodium build flag as separate gates. The package's documented API coverage is not a substitute for a physical-device test.


## 11. Correction: sodium build flag and browser interoperability

A closer reading of the upstream RNQC 1.x documentation reveals two constraints that must be treated separately.

### Native sodium build flag

The RNQC 1.x implementation-coverage document lists `xchacha20-poly1305` as an extended cipher and explicitly states that extended ciphers require `SODIUM_ENABLED=1` on both iOS and Android.

The complete-setup guide's environment-variable subsection is titled **XSalsa20 Support** and describes that cipher family specifically. Do not interpret that narrower setup subsection as evidence that XChaCha20-Poly1305 works without sodium being enabled.

POC must prove the flag reaches the generated native builds:
- iOS: inspect the generated CocoaPods build configuration and confirm the flag is applied before `pod install`.
- Android: inspect the generated Gradle configuration and confirm the corresponding sodium-enabled property reaches the native build.
- In both cases, execute an XChaCha20-Poly1305 round trip in the installed app. A successful prebuild alone is not proof.

References:
- RNQC 1.x implementation coverage: https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md
- RNQC complete setup: https://margelo.github.io/react-native-quick-crypto/docs/introduction/complete-setup

### Browser-side decryption

RNQC's published 1.x coverage lists Argon2id under WebCrypto `subtle.deriveBits` / `subtle.deriveKey`. It lists standard `ChaCha20-Poly1305` for WebCrypto encrypt/decrypt, but XChaCha20-Poly1305 is listed separately as an RNQC extended cipher, not as a WebCrypto algorithm.

Therefore:
- Do not claim browser-native WebCrypto can decrypt MyLife's XChaCha20-Poly1305 archive.
- Do not require RNQC itself to run in the browser.
- The future browser importer needs a separately selected, maintained browser-compatible implementation of the exact XChaCha20-Poly1305 construction (for example, a vetted libsodium WebAssembly binding, subject to API, maintenance, security, and bundle-size review).
- Use the exact same Argon2id parameter set, salt, 32-byte key output, XChaCha nonce, AAD bytes, and ciphertext/tag format on both platforms.
- Create cross-platform known-answer fixtures before any backup format is considered stable. Test native encrypt -> browser decrypt and browser encrypt -> native decrypt, plus modified header/AAD/ciphertext rejection.

Argon2id being listed in RNQC's WebCrypto support table does not, by itself, prove browser interoperability for the complete envelope. The full round trip is the acceptance criterion.

**Status:** Documentation correction. No browser crypto library is selected or validated.

## 12. Archive envelope test fixture requirements

Before selecting an archive container, create a small deterministic test fixture (fixed test-only passphrase, salt, nonce, KDF parameters, header, plaintext, and expected ciphertext/tag) from an independent reference implementation. Never reuse fixture secrets or fixed nonces in production.

The fixture suite must include:
1. Native implementation decrypts a reference-generated archive.
2. Browser implementation decrypts the same archive.
3. Browser implementation encrypts a fixture that native code decrypts.
4. Any one-bit change to authenticated header/AAD or ciphertext fails authentication.
5. Wrong passphrase fails without exposing whether header parsing or authentication was the cause.
6. Unsupported envelope version and out-of-policy KDF parameters are rejected before expensive KDF work.

The archive format is not frozen until these fixtures pass on a physical iPhone and at least one supported desktop browser.
