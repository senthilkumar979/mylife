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


## 11. Archive and bounded-memory feasibility review — 2026-12-17

### Expo file I/O

Expo SDK 58's `expo-file-system` documentation describes:
- `File.readableStream()`, backed by a `FileHandle`, reading 1,024-byte chunks by default.
- `File.writableStream()`, also backed by a `FileHandle`.
- Random-access asynchronous `FileHandle.readBytes()` and `writeBytes()`.
- Explicit `FileHandle.close()` requirements.

This is a useful native file-I/O foundation for a streaming archive pipeline. The SDK 58 docs list these APIs for iOS, Android and tvOS; they do not establish that the exact same Expo FileSystem implementation is available to the future browser importer. The browser importer should use browser File/Blob streams and a shared format-level implementation where possible.

Reference: https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/

### Archive candidate: fflate 0.8.x

The `fflate` project documents:
- Streaming ZIP creation using `Zip`, `ZipDeflate`, `AsyncZipDeflate` and `ZipPassThrough`.
- Streaming extraction using `Unzip` and registered decompression implementations.
- ZIP64 support in the 0.8.4 changelog.
- Browser-oriented async processing using workers, with an explicit worker startup overhead.

This makes fflate a plausible cross-runtime archive candidate, but it is not approved. The React Native runtime must be tested for worker availability and async API behaviour. If worker APIs are unavailable or unreliable, synchronous streaming transforms may block the JS thread; this needs a physical-device benchmark. The archive pipeline must not use convenience APIs that materialize the entire ZIP into one `Uint8Array`.

References:
- https://www.npmjs.com/package/fflate
- https://github.com/101arrowz/fflate/blob/master/CHANGELOG.md

### Important streaming-unzip integrity caveat

A recent upstream issue reports that fflate 0.8.3's streaming `Unzip` can emit an earlier entry when the input archive is truncated before a later entry, without reporting the incomplete archive; `unzipSync` rejects the same input. This means successful per-entry streaming callbacks alone are not proof that the complete ZIP archive was received.

Required safeguards:
- Require and validate the final ZIP end-of-central-directory record (including ZIP64 locator/record when applicable).
- Validate central-directory entry count, offsets, sizes, names and CRCs against the streamed entries.
- Require the encrypted envelope's authenticated payload length and whole-payload integrity checks to pass before treating the archive as valid.
- Add truncation tests at every boundary: inside local header, file data, data descriptor, central directory, ZIP64 structures and end record.
- Never restore/activate data merely because some files were emitted by the streaming parser.

Upstream report: https://github.com/101arrowz/fflate/issues/323

### Encryption / compression pipeline risk

The approved encryption decision specifies XChaCha20-Poly1305 AEAD over the complete compressed payload. The current research has not yet established whether the selected RNQC API can process that payload incrementally while preserving the approved authenticated-envelope semantics.

A one-shot AEAD call over a large archive may require the complete plaintext and ciphertext in memory. That could defeat the bounded-memory archive requirement.

Do not silently replace the approved format. The POC must explicitly measure peak memory and determine whether:
1. the chosen implementation can safely process the agreed envelope with bounded memory; or
2. a separately reviewed, versioned chunked-AEAD envelope design is needed.

Any chunked format would be a change to the approved archive design and requires an explicit product/security decision before implementation. Each chunk would need independent authentication, strict ordering/index binding, nonce uniqueness, authenticated finalization, truncation detection, and a documented browser implementation. Do not invent a home-grown streaming cipher mode.

### Current decision

- Add `fflate` 0.8.x as an archive candidate only.
- Use Expo SDK 58 FileSystem streams as the native file-I/O POC candidate.
- Do not approve fflate until native worker/stream behaviour, memory use, ZIP64, truncation and malformed-archive tests pass.
- Treat streaming ZIP parser completion and encrypted-envelope integrity as separate validation gates.
- Resolve the one-shot-versus-bounded-memory AEAD question before production backup implementation.

**Status:** Documentation research only; no package installation, native archive test, memory benchmark, or physical-device validation has been performed.


## 12. Streaming authenticated encryption — important format discovery

### Libsodium Secretstream

Libsodium provides a dedicated streaming authenticated-encryption construction:
`crypto_secretstream_xchacha20poly1305`.

The official API:
- Initializes an encryption stream with `init_push`, producing a public stream header.
- Authenticates each message independently while maintaining stream state.
- Supports authenticated additional data (AAD) on each push/pull operation.
- Uses encrypted tags including `TAG_MESSAGE`, `TAG_PUSH`, `TAG_REKEY`, and `TAG_FINAL`.
- Requires the receiver to process messages in order and normally continue until a valid `TAG_FINAL` message is received.
- Detects invalid/tampered messages; a missing final tag must be treated as an incomplete/truncated stream.

This is a mature libsodium primitive specifically designed for authenticated encryption of files and streams. It is a much stronger candidate for bounded-memory encrypted backup payloads than manually inventing chunk framing around repeated one-shot AEAD calls.

Official reference: https://doc.libsodium.org/secret-key_cryptography/secretstream

### Compatibility distinction

Do not assume the existing RNQC candidate exposes Secretstream. Its published implementation coverage lists XChaCha20-Poly1305 one-shot AEAD but does not list the Secretstream API.

A separate React Native wrapper repository, `sodium-friends/react-native-libsodium`, documents bindings for:
- `crypto_secretstream_xchacha20poly1305_keygen`
- `init_push` / `push`
- `init_pull` / `pull`
- state, header, key and tag constants

Reference: https://github.com/sodium-friends/react-native-libsodium

This repository is a distinct candidate from the previously documented `serenity-kit/react-native-libsodium`. Do not treat the projects as interchangeable. The sodium-friends wrapper's actual maintenance status, native build compatibility with Expo SDK 58 / RN 0.88 / New Architecture, Argon2id availability, memory ownership, and browser interoperability have not been established. Its API listing is not approval.

### Proposed design investigation (not yet approved)

Investigate a versioned archive envelope that:
1. Derives the stream key from the user passphrase with the already-approved Argon2id KDF and per-archive salt.
2. Compresses the logical backup payload as a stream.
3. Encrypts the compressed bytes using libsodium Secretstream XChaCha20-Poly1305 in bounded chunks.
4. Authenticates immutable envelope metadata as AAD on every message (or via an authenticated initial metadata message), with a precisely specified canonical byte encoding.
5. Requires successful authentication of every chunk and a valid final tag before decompression output can be committed or restore can proceed.
6. Uses strict chunk-size limits, total plaintext/ciphertext limits, and bounded staging.
7. Defines how a browser decryptor implements the exact same stream format.

This would preserve the selected Argon2id KDF and XChaCha20-Poly1305 cryptographic family, but it is **not the same wire format** as the currently documented one-shot AEAD envelope. It is a security-relevant format change and requires explicit user approval before implementation. Do not silently substitute Secretstream.

### Required proof and threat-model checks

- Confirm the selected RN binding implements the official Secretstream algorithm and parameter sizes without JS reimplementation.
- Confirm a maintained browser implementation can read and write the exact same test vectors.
- Validate tamper detection, reorder, duplicate, missing, truncated, appended-after-final, empty stream, and oversized chunk cases.
- Ensure no plaintext is exposed to the active database or restore destination until the final tag and all archive checks pass. Use a staging area and delete it on failure.
- Confirm crash recovery and cleanup for partial encrypted files.
- Test memory use on the oldest supported iPhone with a representative multi-GB archive if that size is in product scope.
- Review nonce/stream-header generation, key lifetime, zeroization, AAD canonicalization, and archive versioning with a security reviewer.

**Current decision:** Secretstream is the leading bounded-memory encryption design candidate for further investigation. It is not approved and no current encryption format is changed by this research.

## 13. fflate streaming unzip clarification

The upstream maintainer clarified that streaming `Unzip` scans local file headers and intentionally behaves like ZIP recovery mode; it does not validate the final central directory or reject an archive merely because the stream ends before later entries. This is expected API behaviour, not a bug that should be assumed fixed in a newer version.

The 0.8.4 changelog clarifies streaming limitations and adds ZIP64 writing support. It also notes that decompression can still expand by up to 1032x in some cases unless output limits or filters are applied.

References:
- https://github.com/101arrowz/fflate/issues/323
- https://github.com/101arrowz/fflate/blob/master/CHANGELOG.md

Therefore:
- Do not use streaming `Unzip` as the sole archive-validity check.
- Require explicit central-directory / end-of-central-directory validation, ZIP64 handling, CRC checks, and bounded decompressed output.
- Treat all archive entry names and metadata as untrusted; reject absolute paths, traversal, duplicate normalized paths, unsupported methods and inconsistent sizes.
- Ensure the complete authenticated encrypted stream is finalized before treating decompressed files as eligible for restore.

**Status:** Research clarification only; no library selection or runtime tests have been completed.


## 14. Native sodium build flag and browser interoperability correction

The RNQC 1.x implementation-coverage document lists `xchacha20-poly1305` as an extended cipher and states that extended ciphers require `SODIUM_ENABLED=1` on iOS and Android.

The complete-setup guide's environment-variable subsection is specifically titled XSalsa20 Support. Do not interpret that narrower subsection as evidence that XChaCha20-Poly1305 works without sodium being enabled.

POC must prove the flag reaches generated native builds:
- iOS: inspect generated CocoaPods build configuration and confirm the flag is applied before `pod install`.
- Android: inspect generated Gradle configuration and confirm the sodium-enabled property reaches the native build.
- Execute an XChaCha20-Poly1305 round trip in the installed app. A successful prebuild alone is not proof.

References:
- RNQC implementation coverage: https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md
- RNQC complete setup: https://margelo.github.io/react-native-quick-crypto/docs/introduction/complete-setup

### Browser-side decryption

RNQC's published 1.x coverage lists Argon2id under WebCrypto `subtle.deriveBits` / `subtle.deriveKey`. It lists standard `ChaCha20-Poly1305` for WebCrypto encrypt/decrypt, but XChaCha20-Poly1305 is listed separately as an RNQC extended cipher, not as a WebCrypto algorithm.

Therefore:
- Do not claim browser-native WebCrypto can decrypt MyLife's XChaCha20-Poly1305 archive.
- Do not require RNQC itself to run in the browser.
- The future browser importer needs a separately selected, maintained browser-compatible implementation of the exact XChaCha20-Poly1305 construction (for example, a vetted libsodium WebAssembly binding, subject to API, maintenance, security, and bundle-size review).
- Use the exact same Argon2id parameter set, salt, 32-byte key output, XChaCha nonce, AAD bytes, and ciphertext/tag format on both platforms.
- Create cross-platform known-answer fixtures before any backup format is considered stable. Test native encrypt -> browser decrypt and browser encrypt -> native decrypt, plus modified header/AAD/ciphertext rejection.

Argon2id appearing in RNQC's WebCrypto support table does not prove browser interoperability for the complete envelope. The full round trip is the acceptance criterion.

### Envelope test fixtures

Before selecting an archive container, create deterministic test-only fixtures from an independent reference implementation. Never reuse fixed salts or nonces in production.

The fixture suite must include:
1. Native implementation decrypts a reference-generated archive.
2. Browser implementation decrypts the same archive.
3. Browser implementation encrypts a fixture that native code decrypts.
4. Any one-bit change to authenticated header/AAD or ciphertext fails authentication.
5. Wrong passphrase fails without exposing whether header parsing or authentication caused the failure.
6. Unsupported envelope version and out-of-policy KDF parameters are rejected before expensive KDF work.

The archive format is not frozen until these fixtures pass on a physical iPhone and at least one supported desktop browser.

**Status:** Documentation correction only. No package is selected or validated; no native build, browser implementation or runtime test is claimed.
