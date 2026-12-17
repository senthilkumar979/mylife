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
