# MyLife implementation plan

## Milestone 1 — Mobile and persistence foundation

- [x] Initialise repository.
- [x] Add Expo SDK 58 TypeScript app shell.
- [x] Add SQLite migration v1 and a test repository.
- [x] Add migration v2 indexes for capture status/date and type/date queries.
- [x] Generate opaque capture IDs with SQLite `randomblob(16)`; remove the non-cryptographic JavaScript fallback.
- [ ] Install dependencies and run typecheck.
- [ ] Verify save/load after app restart on a physical iPhone.
- [ ] Configure native iOS App Group and WidgetKit extension.
- [ ] Verify widget reads a shared, read-only snapshot.
- [ ] Add versioned JSON export and browser import smoke test.

### Validation gate

The code changes above are committed, but they are not yet runtime-validated. Do not mark the dependency, typecheck, persistence, or native-widget items complete until they have been tested on the Mac and iPhone.

## Milestone 2 — Backup and restore

- [x] Define backup and restore requirements, verification sequence, retention, restore safety, and acceptance criteria.
- [x] Decide user-managed passphrase encryption and document key-storage/recovery constraints.
- [ ] Validate iOS destination access and background-write constraints.
- [ ] Validate WAL-safe SQLite snapshot API for the selected Expo SDK.
- [ ] Select and test archive and checksum libraries.
- [ ] Implement verified manual backup.
- [ ] Implement safe restore with pre-restore safety backup.
- [ ] Implement seven-successful-daily-backup retention.
- [ ] Add best-effort automatic backup scheduling and launch-time freshness check.

See [Backup and Restore Design](BACKUP_RESTORE_DESIGN.md). The design is documented; no backup or restore code is implemented yet.

## Milestone 3 — Routine & Reminders

Implement after the foundation gates pass.

## Engineering rules

- The SQLite database in persistent app storage is the local source of truth.
- Do not use Expo Go as the final widget runtime.
- Keep WidgetKit access read-only where possible; prefer a compact App Group snapshot over direct shared-database writes.
- Do not claim iOS guarantees exact-time background execution or widget refresh.
- Do not add a backend, account system or cloud database in v1.
