# MyLife Backup and Restore Design

**Status (2026-12-18):** v2 binary container and v3 attachment-aware encrypted backups are implemented. Daily backup uses Expo BackgroundTask (24-hour **minimum** interval; iOS may defer/skip) plus app launch/foreground fallback. Automatic runs gate on **successful** same-day backup (failures do not burn the day). Retention keeps seven distinct successful `local_date` slots. Remembered passphrase uses Keychain `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (available after first unlock until reboot; not while never-unlocked after reboot). Shared backup lock serializes create/restore/daily jobs. Automatic backups stay in the app's local Documents directory; iCloud Drive sync is not automatic or confirmed. Physical-device validation of BGTask-after-lock, full restore rollback (including process-kill mid-activate crash window), Argon2id timing, and multi-day retention lifecycle remains required.  
**Scope:** iOS v1 local-first data protection  
**Principle:** A backup is successful only after a complete archive has been written and independently verified.

## 1. Goals

- Protect the user's SQLite data and attachments against app failure, accidental deletion, device replacement, and failed migrations.
- Support manual backup and restore.
- Attempt one automatic backup per local calendar day when iOS grants execution time.
- Retain the latest seven successful daily backups.
- Keep a portable, versioned export format that a future web companion can import.
- Keep SQLite as the on-device source of truth. Backups and exports are copies, never live databases.

## 2. Non-goals for v1

- Continuous cloud synchronisation or multi-device conflict resolution.
- A backend, account system, or server-side backup service.
- Guaranteed exact-time background execution.
- Direct browser access to arbitrary iCloud Drive folders.
- Incremental/differential backup optimisation.
- Automatic merging of two different MyLife datasets.

## 3. Data locations

### Active data
- Store the active SQLite database in the app's persistent Application Support / database location, not a cache directory.
- Keep attachments in a persistent app-owned directory.
- Treat app sandbox data as the working copy only. App deletion can remove it.

### Backup destination
- Automatic daily archives are kept in the app's local Documents/MyLifeBackups directory. This is app-sandbox storage, not an iCloud Drive destination.
- The user can export a newly created encrypted archive or any retained daily archive through the iOS share sheet. Choose **Save to Files**, then select **iCloud Drive** to keep an independent off-device copy.
- The app cannot verify that a file selected in the share sheet was saved or that iCloud finished uploading it. UI wording must describe the archive as ready to export, not cloud-backed-up.
- The user can delete an individual app-local daily archive from Backup History after confirmation. This does not delete a previously exported Files/iCloud Drive copy. Automatic retention still keeps up to seven successful local-date slots.
- Persistent iCloud Drive folder access, security-scoped bookmarks, automatic cloud uploads and proof of cloud upload remain deferred.
- App deletion can remove local archives; users should export important copies to Files / iCloud Drive.

### Export
- Provide a portable export that can be saved to Files and explicitly imported by a future web app using a file picker.
- Do not make the web app depend on direct iCloud Drive folder access or SQLite internals.

## 4. Backup package

Use a versioned archive with a manifest and checksums. Suggested logical contents:

```
mylife-backup/
  manifest.json
  database.sqlite
  attachments/
    <attachment-id>.<extension>
    book-covers/
      <book-id>/<cover-file>
  checksums.sha256
```

The logical payload is compressed first, then encrypted as a Secretstream authenticated stream. No plaintext manifest or attachment metadata is exposed outside the encrypted envelope. The versioned envelope contains canonical metadata, the Secretstream initialization header, and unambiguously framed ciphertext chunks. Draft v2 framing is documented in `BACKUP_CRYPTO_POC.md`; it remains provisional until fixture-tested on device and independently interoperable.

### Manifest fields

- `format`: stable identifier, e.g. `mylife-backup`
- `formatVersion`: integer archive-format version
- `appVersion`: app version that produced the archive
- `databaseSchemaVersion`: SQLite schema version
- `createdAtUtc`: ISO-8601 UTC timestamp
- `createdLocalDate`: local calendar date used for daily retention
- `createdTimeZone`: IANA timezone identifier
- `databaseFile`: relative path
- `attachmentCount`: number of included attachments
- `checksums`: relative file paths and SHA-256 digests, or a reference to the checksum file

Do not put secrets, access tokens, or personally identifying device identifiers in the manifest.

## 5. Consistent SQLite snapshot

Never copy the live database file blindly while SQLite WAL mode may be active. That can produce an incomplete or inconsistent copy.

Preferred approach:
1. Ask the database layer to create a consistent snapshot using SQLite's online backup mechanism (or a verified equivalent supported by the selected Expo/native SQLite version).
2. Keep the active database open and usable; snapshot creation must not corrupt or replace it.
3. Run `PRAGMA integrity_check` against the snapshot.
4. Include all attachment files referenced by the snapshot, including book cover images stored under the app-owned `book-covers/` directory.
5. Verify that every referenced attachment exists and is included. Book records store relative attachment paths only; never persist sandbox absolute URIs.
6. Generate checksums after all files have been staged.

Before implementation, verify the exact SQLite backup API available in the selected Expo SDK. If a native bridge is required, isolate it behind a small backup adapter. Do not silently substitute an unsafe file copy.

## 6. Backup transaction and verification

A backup is considered successful only after every step succeeds:

1. Acquire a backup lock; prevent overlapping backup jobs.
2. Create a unique staging directory.
3. Create a WAL-safe SQLite snapshot.
4. Run integrity check on the snapshot.
5. Validate database schema version and required tables.
6. Copy referenced attachments and verify references.
7. Write manifest and SHA-256 checksums.
8. Build the archive in a temporary destination file.
9. Re-open the archive and verify its structure, checksums, manifest, and database integrity.
10. Move/rename the verified archive to its final destination using an atomic operation where the provider supports it.
11. Record successful completion and archive metadata.
12. Only now prune expired backups.

On any failure:
- Mark the attempt as failed with a useful error.
- Keep the previous successful backups.
- Do not prune anything.
- Remove temporary staging files where safe.
- Never report success merely because the archive file exists.

## 7. Retention policy

- Retain the latest seven **successful daily** backups.
- Failed attempts do not count toward retention.
- Use the local calendar date and timezone captured in the manifest to identify daily backup slots; store timestamps in UTC as well.
- Travel, daylight-saving changes, timezone changes, and duplicate attempts on the same local date must not cause accidental deletion.
- Do not delete the last known-good backup as part of a failed or incomplete backup.
- If the destination is unavailable, preserve existing archives and report that the daily backup could not be completed.

## 8. Automatic backup scheduling

- Attempt a daily backup using iOS-supported background execution where available.
- Also check backup freshness on app launch and offer/run a backup when appropriate.
- iOS controls background execution. Exact time and daily execution cannot be guaranteed.
- Avoid scheduling an unbounded number of local notifications or background tasks.
- Show the last successful backup timestamp and distinguish it from the last attempted backup.
- A successful local write to an iCloud Drive provider does not prove remote synchronisation has completed.

## 9. Restore workflow

Restore is destructive to the current working dataset. Require an explicit confirmation.

1. User selects a backup archive.
2. Copy the archive into app-controlled temporary storage.
3. Validate archive format and supported version.
4. Verify all checksums before extracting data into the active location.
5. Validate manifest, SQLite integrity, schema version, and attachment references.
6. Create and verify a safety backup of the current dataset.
7. Restore into a staging database and staging attachment directory.
8. Run integrity and relationship checks against the staged dataset.
9. Close active database connections.
10. Replace active database and attachment directory using a recoverable swap procedure.
11. Reopen database and verify the restored dataset.
12. If activation fails, roll back to the previous dataset and retain the safety backup.
13. Refresh widget snapshot and derived UI state after successful restore.

Never overwrite the active database directly from an unverified archive.

## 10. User-facing backup status

The app should show:
- Last successful backup date/time.
- Last attempt date/time and outcome.
- Destination name and whether it is currently accessible.
- Number of retained successful daily backups.
- Most recent archive size.
- Clear error and recovery guidance when a backup fails.
- A manual **Back Up Now** action.
- A manual **Restore Backup** action with a clear destructive-action warning.

Use precise labels:
- **Backup created locally** means the file was written and verified at the selected provider URL.
- **iCloud sync status** should only be shown if the platform exposes a reliable state. Do not infer cloud completion from file existence.

## 11. Portability and future web companion

The backup archive is an app recovery format. The portable export is a separately versioned data interchange format.

- Export domain records as JSON with a stable `formatVersion`.
- Include stable IDs, relationships, timestamps, and attachment references.
- Preserve original currency and the provenance of any converted amounts.
- Include attachment payloads or a clearly specified attachment bundle. Book cover paths are relative references and the corresponding image bytes must be included.
- Do not expose SQLite table layout as the public interchange contract.
- Future web import must use an explicit file picker, validate format and relationships, and initially remain read-only.
- Keep export/import schema evolution independent from SQLite migration numbers.

## 12. Failure cases to test

- App terminates during snapshot, archive creation, and final write.
- Device runs out of storage.
- iCloud Drive / Files provider is unavailable or access is revoked.
- Database is in WAL mode with active writes.
- Missing or corrupt attachment.
- Corrupt archive, altered checksum, unsupported format version.
- Restore interrupted before and during activation.
- Safety backup cannot be created.
- App upgraded across multiple database schema versions.
- Timezone changes, daylight-saving transitions, and travel across dates.
- Repeated backup attempts on the same local calendar date.
- Seven-backup retention when the newest attempt fails.

## 13. Acceptance criteria

- A backup is never marked successful until the archive and database are verified.
- A failed backup never deletes a previous successful backup.
- The latest seven successful daily backups are retained.
- Restore validates the archive before changing active data.
- Restore creates a verified safety backup first.
- Failed restore leaves the previous working dataset recoverable.
- Attachments survive backup and restore with valid references.
- Manual backup and restore work without network access when the selected destination is locally available.
- Backup status clearly distinguishes local archive creation from iCloud synchronisation.
- Export format is documented and independent of SQLite implementation details.

## 14. Encryption design — Secretstream direction approved, not implemented

**Decision:** v1 backup archives use a user-managed passphrase and libsodium `crypto_secretstream_xchacha20poly1305` as the preferred authenticated streaming construction. One-shot XChaCha20-Poly1305 is fallback only if Secretstream fails the POC gates.

### Cryptographic envelope
- Compress the complete logical backup payload first, then encrypt it. The manifest, database, attachments, and checksums must all be inside the encrypted payload.
- Derive a 256-bit encryption key from the passphrase using **Argon2id**.
- Use **XChaCha20-Poly1305 Secretstream** for authenticated chunked encryption. Store the generated Secretstream header in the versioned envelope; authenticate canonical envelope metadata as AAD on every message.
- Generate a fresh cryptographically secure random Argon2id salt for every archive. Secretstream generates its own per-stream initialization header; do not invent or separately supply a one-shot nonce.
- Use a versioned envelope header containing format version, algorithm identifiers, Argon2id parameters, salt, Secretstream header, chunk/framing policy and stream length metadata.
- Define a canonical, unambiguous byte encoding for envelope metadata and authenticate those exact bytes as AAD for every Secretstream message.
- Require exactly one authenticated FINAL tag at end-of-stream. Reject missing FINAL, malformed framing, and any trailing bytes after FINAL.
- Use a maintained, audited libsodium implementation. Do not implement cryptographic primitives.
- Validate native Expo compatibility and future browser compatibility before selecting the final package/integration.
- Benchmark Argon2id parameters on supported physical iPhones. Store the parameters in each archive and enforce strict upper bounds before performing expensive KDF work.

### Passphrase handling
- The user sets and confirms a passphrase. Recommend at least 16 characters; password-manager-generated passphrases are supported. Do not impose arbitrary character-composition rules.
- Never store the passphrase in logs, analytics, manifests, SQLite, crash reports, or ordinary application preferences.
- Clearly warn: **If the passphrase is lost, MyLife cannot recover or decrypt the backup.**
- Recommend storing the passphrase in a password manager and keeping an independent recovery copy.
- Optionally offer **Remember passphrase on this device** as an explicit opt-in for unattended backup.
- If opted in, store the secret only in iOS Keychain using an accessibility class validated for the required background access. Device-only/non-migrating semantics must be explicitly verified: Expo SDK 58 marks `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` deprecated, while `AFTER_FIRST_UNLOCK` does not promise device-only behaviour. If device-only storage is mandatory, use a reviewed native Keychain adapter rather than silently claiming SecureStore provides it. Never use AsyncStorage, SQLite, files, or App Group defaults.
- Validate Keychain availability during background execution on a physical device. If the passphrase is not remembered, require it for each backup and do not claim unattended encrypted backup can run.
- A replacement device requires the user to enter the passphrase again. The old device's Keychain item is not a recovery mechanism.
- Provide an explicit **Forget remembered passphrase** action that deletes the Keychain item. iOS Keychain entries may survive app uninstall/reinstall with the same bundle ID, so uninstall is not a reliable secret-erasure mechanism.

### Restore and failure handling
- Validate the envelope version, framing metadata and strict KDF parameter bounds before deriving a key.
- Ask for the passphrase, derive the key, and authenticate/decrypt each Secretstream message into isolated bounded staging. Do not treat the stream as complete until exactly one valid FINAL tag is authenticated and no trailing bytes remain.
- Only then decompress/validate the archive within strict output limits; do not activate any staged data before all archive checks pass.
- Decompress only into a bounded staging area; then validate the manifest, checksums, SQLite integrity, schema, attachment references, and relationships before activation.
- Wrong passphrase and tampered archive should produce a generic authentication/decryption failure; do not leak secret-dependent details.
- Test wrong passphrase, truncated stream, missing/invalid FINAL, trailing bytes, reordered/duplicated/missing/modified chunks, unsupported version, modified authenticated header/AAD, excessive KDF parameters, archive bombs, path traversal, secret leakage, replacement-device restore, and native/browser interoperability.

## 15. Remaining engineering decisions and validation

1. **Destination semantics:** validate whether the chosen iOS document-provider approach supports reliable repeated writes and background access to the selected iCloud Drive folder. If not, use an app-owned iCloud ubiquity container or require manual export; do not promise unsupported background access.
2. **SQLite snapshot API:** validate the supported online backup mechanism against the exact Expo SDK and native SQLite version.
3. **Archive and crypto libraries:** select and test maintained ZIP/compression, checksum, native Secretstream binding, and browser Secretstream implementation compatible with the Expo runtime and future web importer. Benchmark one-shot only as a fallback comparison.

The encryption approach is approved as a design decision, but it is not implemented or runtime-validated. This document does not claim that backup or restore is implemented.


### Current v2 prototype boundary

The v2 format encrypts the manifest and SQLite snapshot in one Secretstream payload. Draft v3 extends the encrypted payload with a database SHA-256/size record and ordered book-cover attachments, each with a SHA-256/size record. A small cleartext envelope header carries only format version and bounded Argon2id/crypto parameters needed to derive the key; those fields are authenticated as AAD. Native packing/extraction streams bounded chunks. v3 currently covers only the attachment type present in v1 (`books.cover_path`); additional attachment classes require an explicit schema/format extension.
