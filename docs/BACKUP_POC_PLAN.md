# MyLife backup foundation — executable POC plan

**Status (2026-12-18):** v2 binary container and v3 attachment-aware payload are implemented; the user reports 12/12 Crypto POC checks passed. The current feature branch adds an Expo iOS background task (24-hour minimum interval), app-launch fallback, local history and seven-backup retention. iOS may defer or skip background work; physical-device task execution, restore rollback, native v3 build and end-to-end retention testing remain open. Automatic iCloud Drive destination remains deferred.  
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
- A prototype implementation now exists, but it must not be described as production-ready until the relevant POC gates and restore-safety criteria pass.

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


## 13. Secretstream binding review — research only

The user-approved format direction is libsodium `crypto_secretstream_xchacha20poly1305`. A package is not approved by this review.

### Candidate findings

| Candidate | Secretstream API evidence | Current assessment |
|---|---|---|
| `serenity-kit/react-native-libsodium` | Its published README documents XChaCha one-shot APIs and a limited wrapper surface; Secretstream methods are not shown in the inspected API listing. | Do not assume Secretstream exists. Ask maintainer / inspect exact pinned source and generated types. |
| `sodium-friends/react-native-libsodium` | Its published API docs list Secretstream constants and push/pull/rekey methods. | Strongest API lead so far, but not approved: maintenance, Expo SDK 58 / RN 0.88 / New Architecture compatibility, browser counterpart and buffer lifecycle need validation. |
| `react-native-quick-crypto` 1.x | Previously reviewed coverage lists Argon2id and XChaCha extended cipher, but not Secretstream API. | Not a Secretstream binding based on published coverage; retain only as a possible Argon2id candidate if compatible and independently validated. |

References:
- https://github.com/serenity-kit/react-native-libsodium
- https://github.com/sodium-friends/react-native-libsodium
- https://sodium-friends.github.io/docs/docs/streamencryption
- https://margelo.github.io/react-native-quick-crypto/

### Important API facts from upstream libsodium

- `init_push` creates a stream state and emits a public stream header required by `init_pull`.
- Each `push` message adds `crypto_secretstream_xchacha20poly1305_ABYTES` bytes of overhead.
- Tags include MESSAGE, PUSH, REKEY and FINAL; tags are authenticated/encrypted as part of the stream.
- `FINAL` marks end-of-stream and erases the prior stream key.
- The receiver must authenticate every message and require FINAL at end-of-file. Reject any bytes after FINAL.
- The API performs automatic rekeying before the internal counter wraps; explicit REKEY is optional.

Do not infer that the React Native wrapper exposes every upstream API just because the upstream C library does.

### Gate 2 revised sequence

1. Inspect exact published package tarball/version, source, TypeScript declarations and native implementation for init_push, push, init_pull, pull, constants and state handling.
2. Confirm project maintenance: recent releases/commits, open security issues, CI on supported toolchain, reproducible native builds and license.
3. Build a minimal Expo SDK 58 / RN 0.88 physical-iPhone dev client with New Architecture.
4. Test native round trip, wrong key, altered header/AAD/ciphertext, truncated message, missing FINAL, appended bytes after FINAL, empty stream and multi-chunk stream.
5. Inspect ownership/copy semantics for JS/native buffers, state cleanup and zeroization. Ensure no state object or key is accidentally retained.
6. Select a separately maintained browser implementation exposing the same Secretstream construction. Verify exact API semantics and bidirectional deterministic fixtures.
7. Only then freeze the binary envelope framing and move to full backup integration.

### Benchmark protocol

Run on a physical iPhone, not simulator. Use identical deterministic compressed input fixtures of 10 MB, 100 MB and 500 MB. Compare Secretstream chunk sizes 64 KiB, 256 KiB and 1 MiB. Compare one-shot only as a fallback baseline. Perform one warm-up and five measured runs per configuration.

Record:
- encryption and decryption wall time;
- peak resident memory (not only JS heap);
- CPU time and UI responsiveness;
- output size and bytes written;
- first-chunk latency;
- failure detection and cleanup time.

Benchmark Argon2id derivation separately so its intentionally expensive cost does not hide stream-encryption performance. Report median and worst observed run; do not present estimates as measurements.

Proposed acceptance targets remain provisional: bounded memory that does not scale with total archive size, 500 MB fixture without memory termination, and no more than 25% slower than one-shot for comparable work unless measured reliability/memory gains justify the difference.

**Status:** Source/API review only. No package install, build, benchmark or device test has been performed.


## 14. Cross-platform Secretstream candidate review — 2026-12-17

This section records a follow-up source-level review. It does not approve a package or claim runtime compatibility.

### Browser candidate — libsodium.js

The official `jedisct1/libsodium.js` project publishes `libsodium-wrappers-sumo`, whose README demonstrates the Secretstream API:
- `crypto_secretstream_xchacha20poly1305_init_push`;
- `crypto_secretstream_xchacha20poly1305_push`;
- `crypto_secretstream_xchacha20poly1305_init_pull`;
- `crypto_secretstream_xchacha20poly1305_pull`;
- explicit state cleanup using `sodium.free(state)`.

The sumo wrapper is the relevant browser package because it exposes the broader function set. The reviewed npm page reports version 0.8.4. This is a credible browser implementation candidate, not yet a validated MyLife dependency. Pin and test an exact version; verify browser bundling, worker strategy, memory behaviour and the precise AAD/tag/state semantics used by the native counterpart.

References:
- https://github.com/jedisct1/libsodium.js
- https://www.npmjs.com/package/libsodium-wrappers-sumo

### Additional native candidate — @ammarahmed/react-native-sodium

The published README for `@ammarahmed/react-native-sodium@2.0.0-alpha.3` documents:
- native file encryption/decryption using libsodium Secretstream in 512 KiB chunks;
- Argon2-based password key derivation;
- precompiled libsodium binaries;
- an example app with round-trip, chunk-boundary, error and benchmark tests.

However, its documented `deriveKey()` uses **Argon2i13**, with 8 MiB memory and 3 passes. Its separate `hashPassword()` uses Argon2id13 for a server-side login hash; that is not documented as the backup encryption key derivation API. The current MyLife decision requires Argon2id producing a 256-bit key, with policy-controlled KDF parameters stored in the archive. Therefore this package does **not** meet the approved KDF requirement as documented and must not be adopted as-is.

Additional practical risks:
- The reviewed release is an alpha, not a stable release.
- The README documents an iOS simulator arm64 exclusion because the bundled library lacks an arm64-simulator slice.
- Android requires a manual Gradle subproject include.
- Its file API writes ciphertext into a package-managed cache directory and has package-specific metadata/format; it is not automatically compatible with the MyLife envelope.
- Its benchmark figures are emulator results supplied by the package author, not MyLife measurements.

Possible next action only if this candidate remains attractive: inspect the exact 2.0.0-alpha.3 source and native implementation to determine whether a direct, configurable Argon2id `crypto_pwhash` API can be exposed safely without changing the library's cryptographic primitives. Otherwise reject it for MyLife's approved KDF policy.

Reference:
- https://www.npmjs.com/package/@ammarahmed/react-native-sodium

### Reassessment — sodium-friends/react-native-libsodium

The GitHub repository metadata reports a last push in April 2022, 9 stars and 2 open issues. Its README lists Secretstream constants, but the available evidence does not establish current maintenance or compatibility with Expo SDK 58 / React Native 0.88 / New Architecture. This candidate should be treated as **stale / high risk**, not the leading implementation choice. Do not spend POC time on it unless new maintainer activity or a maintained fork is demonstrated.

Reference:
- https://github.com/sodium-friends/react-native-libsodium

### Current candidate disposition

| Candidate | Secretstream | Approved Argon2id KDF | Disposition |
|---|---|---|---|
| `sodium-friends/react-native-libsodium` | API documented | Not established | High maintenance/compatibility risk; deprioritise |
| `@ammarahmed/react-native-sodium@2.0.0-alpha.3` | File API documented | No; documented `deriveKey` is Argon2i13 | Reject as-is; source inspection only if Argon2id can be exposed cleanly |
| `libsodium-wrappers-sumo@0.8.4` | API documented | Browser Argon2id support needs exact fixture verification | Browser candidate for POC |
| `serenity-kit/react-native-libsodium` | Not shown in inspected API listing | Requires verification | Do not assume Secretstream support |
| `react-native-quick-crypto` 1.x | Not shown in inspected coverage | Argon2id coverage documented | Not a Secretstream binding |

**Decision:** No native Secretstream binding is currently approved. Do not weaken the approved Argon2id requirement to fit a package. Prefer a maintained native Expo module wrapping upstream libsodium if no existing binding exposes the exact Secretstream and Argon2id APIs with acceptable maintenance and build compatibility.

**Status:** Source/documentation review only. No package was installed, no code was built, and no crypto fixture or physical-device test was run.


## 15. Correction — native Secretstream API evidence in @ammarahmed/react-native-sodium

A later inspection of the currently published npm README provides stronger evidence than the initial candidate review: `@ammarahmed/react-native-sodium@2.0.0-alpha.3` explicitly documents native file encryption/decryption using libsodium Secretstream in 512 KiB chunks. It must therefore be recorded as a **Secretstream API candidate**, not as a package with no Secretstream support.

The blocker remains key derivation. The same README explicitly documents:
- `deriveKey()`: Argon2i13, 8 MiB, 3 passes;
- `hashPassword()`: Argon2id13 for a server-side login hash, with a different purpose and parameters.

Neither documented API satisfies MyLife's requirement for a configurable Argon2id-derived 256-bit backup key. Do not use the login-hash API as a key derivation function. Do not infer the raw `crypto_pwhash` API is exposed unless the exact published TypeScript declarations and native implementation prove it.

The package also remains alpha, requires a manual Android Gradle subproject include, and documents an iOS simulator arm64 exclusion due to the bundled binary. Its built-in file API writes to its own cache location and uses its own metadata; MyLife would need to validate whether lower-level stream primitives can be used with MyLife's own file framing and staging pipeline.

### Revised candidate disposition

| Candidate | Secretstream API | Argon2id backup KDF | Assessment |
|---|---|---|---|
| `@ammarahmed/react-native-sodium@2.0.0-alpha.3` | Explicit native file Secretstream API documented | No documented compliant API | Highest-priority native source-inspection candidate; not approved |
| `sodium-friends/react-native-libsodium` | Constants and methods documented | `crypto_pwhash` constants appear in README, exact callable API/runtime unverified | Deprioritise due to stale repository activity |
| `serenity-kit/react-native-libsodium` | Not shown in inspected API | Native `crypto_pwhash` not established | Do not assume required API |
| `react-native-quick-crypto` 1.x | Not shown in inspected coverage | Argon2id documented | Not a Secretstream binding |
| `libsodium-wrappers-sumo` | Browser Secretstream API documented | Browser Argon2id needs exact fixture validation | Browser POC candidate |

### Next source-level gate for @ammarahmed/react-native-sodium

Before any installation:
1. Inspect the exact 2.0.0-alpha.3 tarball, `types.ts`, iOS and Android native implementations.
2. Determine whether raw `crypto_pwhash` with Argon2id13, caller-supplied salt, caller-selected ops/memory limits and 32-byte output is exposed. If not, do not use `deriveKey()` or `hashPassword()` as a workaround.
3. Determine whether its low-level Secretstream API can encrypt/decrypt arbitrary MyLife-managed file streams rather than only package-managed cache files.
4. Check whether the package's native binary is built from a documented and auditable libsodium version, and whether source/binary provenance and build reproducibility are adequate.
5. Check whether Expo SDK 58 / RN 0.88 / New Architecture integration can be made reliable without maintaining fragile project-specific Podfile/Gradle edits.
6. Only if the source gate passes, build a throwaway dev-client POC and run cross-implementation fixtures against `libsodium-wrappers-sumo`.

**Updated conclusion:** This package is now the most concrete native Secretstream lead, but its documented Argon2i13 key derivation is incompatible with the approved MyLife security design. No dependency is approved. A small maintained Expo module wrapping upstream libsodium remains the fallback if the candidate cannot expose compliant Argon2id safely.

Reference:
- https://www.npmjs.com/package/@ammarahmed/react-native-sodium

**Status:** Published README/API evidence only. No package install, build, source-level audit, benchmark or device test has been performed.


## 16. Source audit access result — 2026-12-17

The exact published package source for `@ammarahmed/react-native-sodium@2.0.0-alpha.3` has **not** been audited yet.

The npm search result identifies the package homepage/repository as `https://github.com/lyubo/react-native-sodium`. The accessible GitHub repository currently exposes the older unscoped `react-native-sodium@0.4.0` package, and the published alpha tag/ref could not be resolved there. Therefore that repository must not be treated as the source for the scoped alpha package, and no conclusions about its exact TypeScript exports or native implementation can be drawn from it.

The available public README evidence still supports only these statements:
- The alpha README documents file-level Secretstream encryption/decryption in 512 KiB chunks.
- Its documented `deriveKey()` uses Argon2i13.
- Its documented `hashPassword()` is an Argon2id login-hash operation, not a documented backup KDF.

**Do not claim that raw `crypto_pwhash` is absent or present.** The exact npm tarball, declarations, iOS/Android source and binary provenance remain unverified.

### Required next action

Retrieve the exact npm tarball for `@ammarahmed/react-native-sodium@2.0.0-alpha.3` from the package registry and inspect its contents locally. Verify:
1. Package `repository`, `dist.tarball`, `gitHead`, integrity and provenance metadata.
2. Actual exported TypeScript API and generated declarations.
3. Whether a configurable raw Argon2id `crypto_pwhash` API accepts caller-provided salt, opslimit, memlimit and 32-byte output.
4. Whether arbitrary-file Secretstream primitives or only package-managed file operations are exposed.
5. Native iOS/Android implementation, libsodium version/source provenance, build reproducibility and React Native New Architecture compatibility.

If the exact tarball cannot be obtained or source provenance cannot be established, reject the package for production use and proceed to a small, auditable Expo native module around upstream libsodium.

**Status:** Source audit blocked by package/repository mismatch. No package install, build, native source audit, benchmark or device test was performed.


## 17. Public API surface assessment — @ammarahmed/react-native-sodium@2.0.0-alpha.3

The npm-published README's API table documents:
- `deriveKey` (Argon2i13);
- `hashPassword` (Argon2id13 login hash);
- one-shot `encrypt` / `decrypt`;
- `encryptMulti` / `decryptMulti`;
- file-level `encryptFile` / `decryptFile` using Secretstream;
- `hashFile`.

The documented API does **not** list a raw configurable `crypto_pwhash` / Argon2id KDF method, nor low-level Secretstream `init_push`, `push`, `init_pull`, `pull` operations. Its file API writes ciphertext to a package-managed cache path; decryption supports package-defined output modes including cache/file. This does not prove that the library cannot internally support arbitrary output paths, but it does not document the low-level controls MyLife needs for its own envelope, AAD and staging design.

The README describes precompiled native binaries; exact binary provenance and reproducibility remain unverified.

### Candidate decision

**Do not select this package for MyLife's production backup implementation.** It demonstrates that a React Native Secretstream file wrapper exists, but its documented API does not establish a configurable Argon2id backup KDF or the low-level stream controls required by the approved format.

This is a documentation-surface rejection, not a completed native source audit. The exact npm tarball, generated declarations and native source still have not been inspected. If a future exact-source audit demonstrates the required lower-level APIs, this decision can be revisited; do not rely on undocumented exports.

### Preferred implementation direction

Proceed with a small, purpose-built Expo Modules API wrapper around a pinned upstream libsodium release for **iOS first**. Keep the module narrow and file-oriented:
1. Argon2id `crypto_pwhash` with caller-provided 16-byte salt, bounded/validated opslimit and memlimit, and exactly 32-byte output.
2. Secretstream `init_push` / `push` / `init_pull` / `pull` over MyLife-owned file handles, with explicit AAD and FINAL-tag enforcement.
3. Bounded native file I/O; no whole-archive JS buffers.
4. Explicit native key/state cleanup and best-effort zeroization, with no secret values in exceptions/logs.
5. Version/build provenance for libsodium and deterministic cross-platform fixtures against `libsodium-wrappers-sumo`.

Do not build the wrapper until Gate 0 baseline (install, typecheck, iOS dev build) is green. Build it as a throwaway POC first, not as production backup flow.

**Status:** Public README/API surface reviewed. Exact tarball/native source audit, package installation, native build, crypto fixtures, benchmarks and physical-device tests remain outstanding.

## 18. iOS-first Expo/libsodium module POC contract

### SDK compatibility constraint

MyLife currently targets Expo SDK 58. Use the Expo Modules API 1.0 Module DSL for this POC. Expo's current documentation says the newer Modules API 2.0 templates require SDK 59 or later; SDK 56–58 local modules default to API 1.0. Do not copy API 2.0 examples or upgrade MyLife to SDK 59 merely to use the newer syntax. Reassess after SDK 58 baseline is green.

Create a local iOS-only Expo module inside this app, using the official local-module scaffold. Do not publish a reusable npm package and do not add Android code for this iOS-only POC.

### Native dependency strategy

Use a pinned, verified upstream libsodium source release and produce an iOS XCFramework using the official Apple build script. Record the source release, archive checksum/signature verification, build-tool versions, architectures, deployment target and XCFramework checksum. Prefer building from source over adopting an opaque precompiled binary. Do not commit generated build products unless required by the agreed repository policy.

The module's podspec should link the verified XCFramework through CocoaPods. Avoid manually editing generated Xcode project files; use the local Expo module and podspec integration. Confirm the exact linkage and static/dynamic framework behaviour in the POC before settling it.

### Narrow native API boundary

The POC should expose file-oriented async methods, not raw crypto state or derived keys to JavaScript. Proposed shape (not yet a frozen public API):
- encryptFile(inputUrl, outputUrl, passphrase, envelopeMetadata)
- decryptFile(inputUrl, outputUrl, passphrase, expectedMetadata)

Native implementation responsibilities:
1. Validate paths, file sizes, envelope version and KDF parameters before expensive work.
2. Generate a fresh random salt for each backup.
3. Derive exactly 32 bytes with libsodium Argon2id crypto_pwhash; accept only the versioned, bounded KDF policy. Never allow archive-provided parameters to exceed local hard limits.
4. Initialize Secretstream and write its header and framed encrypted messages to a temporary output file.
5. Authenticate canonical envelope metadata as AAD consistently for every message.
6. On decrypt, authenticate every message and require exactly one valid FINAL tag at end-of-file; reject truncation, missing FINAL and trailing bytes.
7. Keep keys and Secretstream state in native memory; never return them to JS, SQLite, logs or exceptions.
8. Process bounded chunks from file handles; never read the whole archive into JS or native memory.
9. Write only to a caller-provided staging path. Never overwrite the active database or final backup path before verification/atomic promotion.
10. Clear mutable key/state buffers on every success and failure path using libsodium zeroization APIs where applicable.

The passphrase must not be persisted by this module. Keychain storage remains a separate, later POC.

### POC phases and acceptance

P0 — Build integration
- Baseline app dependency installation, typecheck and iOS development build pass first.
- Scaffold local iOS module with SDK 58-compatible Module DSL.
- Link a pinned libsodium XCFramework.
- Expose only a harmless native getVersion() diagnostic initially.
- Build and launch on a physical iPhone.

P1 — Argon2id
- Add async native KDF call with explicit passphrase encoding and salt validation.
- Compare output against independent libsodium known-answer fixtures.
- Test invalid salt/parameter lengths, minimum/maximum policy bounds and allocation failures.
- Confirm UI remains responsive and no key bytes cross into JS.
- Test wrong passphrase at the later full-stream stage.

P2 — Secretstream file round trip
- Implement file-backed encrypt/decrypt with fixed-size buffers.
- Test empty input, one chunk, chunk boundary ±1 byte, many chunks and large fixture.
- Reject altered header, AAD, chunk, order, duplicate, truncation, missing FINAL and trailing bytes.
- Verify temporary outputs are deleted on every failure.
- Cross-test against libsodium-wrappers-sumo browser fixtures in both directions.

P3 — Physical-device performance
- Benchmark 10 MB, 100 MB and 500 MB compressed payload fixtures on the oldest supported iPhone.
- Measure Argon2id separately from stream encryption/decryption.
- Record wall time, peak resident memory, CPU, UI responsiveness, bytes written and cleanup/failure time.
- Require bounded memory and no termination on the 500 MB fixture.

### Stop conditions

Stop and reassess if:
- upstream source provenance or build reproducibility cannot be established;
- Expo SDK 58 / RN 0.88 / New Architecture integration requires fragile generated-project patches;
- the module cannot keep keys/state out of JavaScript and logs;
- memory scales with total archive size;
- native/browser fixtures disagree;
- any tampered or incomplete stream is accepted.

This is a POC contract only. It does not freeze the envelope framing, public TypeScript API, chunk size, libsodium release, KDF cost parameters or production dependency versions.

## Draft v2/v3 container framing

The draft v2 container uses `MYLIFEBAK` + a 4-byte big-endian header length + a bounded JSON envelope header + Secretstream ciphertext. The authenticated encrypted plaintext begins with a 4-byte big-endian manifest length and the manifest JSON, followed by the raw SQLite snapshot. The header contains only the KDF/crypto fields required before key derivation; the full manifest remains encrypted. Native file framing copies 1 MiB chunks. v1 JSON archives remain importable for compatibility. This framing is provisional until native compilation, malformed-input fixtures, device round trips and independent interoperability tests pass.


## Draft v3 attachment implementation

The v3 payload extends the encrypted manifest with database and attachment size/SHA-256 records. Native code streams the database and referenced book covers into the encrypted payload and verifies each digest while writing and extracting. Restore stages the database and `book-covers/` tree, validates that the staged DB references exactly the manifest attachment paths, then attempts a directory swap with rollback alongside database activation. This remains a prototype until native compilation, physical-device round trips, interrupted restore tests and concurrent database access tests pass.
