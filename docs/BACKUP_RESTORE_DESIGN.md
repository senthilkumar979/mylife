# MyLife Backup and Restore Design

**Status:** Design proposal — not implemented or runtime-validated  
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
- User selects a destination in Files / iCloud Drive.
- The implementation must use iOS-supported document-provider and security-scoped access patterns.
- Do not assume a stored path remains permanently accessible. Revalidate access and surface permission failures.
- iCloud Drive upload/synchronisation may be delayed or unavailable. A locally written archive is not proof that it has reached iCloud servers.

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
  checksums.sha256
```

The logical payload is compressed first, then encrypted as a whole. The resulting encrypted file is a versioned MyLife backup package (for example, `.mylifebackup`), not a plain ZIP with an exposed database or manifest. The encryption envelope and algorithm identifiers are specified in Section 14.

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
4. Include all attachment files referenced by the snapshot.
5. Verify that every referenced attachment exists and is included.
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
- Include attachment payloads or a clearly specified attachment bundle.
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

## 14. Encryption and key management — decided

**Decision: encrypt every backup using a passphrase chosen and managed by the user.** No plaintext database, attachments, manifest, or file names should be exposed in the backup package.

### Cryptographic construction

- Compress the complete logical backup payload before encryption.
- Derive a 256-bit encryption key from the user passphrase using **Argon2id** with a fresh cryptographically random salt for every backup.
- Encrypt the compressed payload with **XChaCha20-Poly1305** authenticated encryption.
- Generate a fresh cryptographically random nonce for every backup. Never reuse a nonce with the same derived key.
- Authenticate the versioned envelope header as associated data (AAD), so algorithm identifiers and KDF parameters cannot be modified undetected.
- Store the salt, nonce, KDF parameters, algorithm identifiers, envelope version, and ciphertext length in a small, strictly parsed header. These fields are not secret. The manifest and all backup contents remain encrypted.
- Use a maintained, audited implementation such as libsodium, subject to a native iOS and future browser compatibility proof of concept. Do not implement cryptographic primitives ourselves.
- Use conservative, versioned Argon2id parameters. Benchmark on supported iPhones and choose parameters that impose meaningful offline-guessing cost without causing memory pressure or unacceptable restore times. Store the exact parameters in each envelope so they can be upgraded for future backups.
- Use constant-time authentication/verification provided by the crypto library. Reject the archive before decompression if authentication fails.

### Passphrase rules

- The user creates and confirms the passphrase during backup setup. Enforce a strong minimum length (recommend at least 16 characters); allow password-manager-generated passphrases and do not impose arbitrary composition rules.
- Never log, analytics-track, export, or place the passphrase in the manifest, database, crash reports, or ordinary app preferences.
- Do not silently generate a device-only encryption key. The passphrase must be sufficient to restore the archive on a replacement device and, eventually, in the web companion.
- The app must clearly state: **if the passphrase is lost, MyLife cannot recover or decrypt the backup.** Encourage the user to save it in a password manager and keep an independent recovery copy.
- For unattended daily backups, offer an explicit **Remember passphrase on this device** option. If enabled, store the passphrase in iOS Keychain using a device-only, non-synchronising accessibility class appropriate for background access after first unlock. Never store it in AsyncStorage, SQLite, files, or App Group shared defaults. Validate actual background availability on device. If the user does not opt in, require passphrase entry for each backup and do not claim unattended encrypted backups will run.
- A replacement device must prompt the user to enter the same passphrase. A Keychain item from the old device is not the recovery mechanism.
- Provide a way to forget the locally remembered passphrase. This must not delete existing encrypted archives.

### Restore behaviour

1. Parse and validate the small envelope header with strict size and parameter bounds.
2. Ask the user for the passphrase, unless the user explicitly opted to use a locally remembered Keychain secret.
3. Derive the key using the parameters stored in the envelope.
4. Authenticate and decrypt the complete payload. A wrong passphrase and a modified archive must fail with a generic message that does not disclose sensitive cryptographic details.
5. Only after successful authentication, decompress into a bounded staging area and continue with manifest, checksum, SQLite, and attachment validation.
6. Never overwrite the active dataset when authentication or any later validation fails.

### Security and compatibility tests

- Wrong passphrase, truncated header, unsupported envelope version, modified header, modified ciphertext, and invalid authentication tag.
- Excessive Argon2id parameters and oversized ciphertext must be rejected before expensive allocation or work.
- Corrupt or malicious compressed payloads must be bounded by maximum archive size, decompressed size, file count, and path validation; reject path traversal and duplicate paths.
- Confirm passphrase never appears in logs, backups, crash reports, or ordinary preferences.
- Verify the same archive can be decrypted on a replacement iPhone and by a future browser importer using the same documented, versioned algorithms.
- Verify Keychain background access behaviour on physical devices before relying on automatic backups.

## 15. Remaining implementation decisions

1. **Destination semantics:** validate whether the chosen iOS document-provider approach supports reliable repeated writes and background access to the selected iCloud Drive folder. If not, use an app-owned iCloud ubiquity container or require manual export; do not promise unsupported background access.
2. **SQLite snapshot API:** validate the supported online backup mechanism against the exact Expo SDK and native SQLite version.
3. **Archive and crypto libraries:** prove that the selected maintained ZIP/compression and libsodium implementation works in the Expo native runtime and can be reused by a future browser importer.
4. **Argon2id cost parameters:** benchmark and select explicit parameters on supported devices before shipping; do not accept arbitrary parameters from an untrusted archive without strict upper bounds.

This document defines requirements; it does not claim that backup or restore is implemented.
