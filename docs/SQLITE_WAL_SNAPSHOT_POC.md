# SQLite WAL snapshot POC — Gate 1

This harness is developer-only and uses two isolated databases:
- `mylife-wal-poc-source.db`
- `mylife-wal-poc-snapshot.db`

It never opens or changes `mylife.db`, production migrations, or user records.

## Automated checks

The in-app tool:
1. Resets the two dedicated POC databases and their test table.
2. Enables WAL on the source and inserts 20 committed seed batches (two rows per transaction).
3. Runs 80 two-row transactions while `SQLite.backupDatabaseAsync()` snapshots the source (`sourceDatabaseName` / `destDatabaseName` must be the SQLite schema name `main` on each open connection, not the `.db` file name).
4. Closes and reopens both databases.
5. Checks snapshot and source integrity, verifies every seed batch, rejects incomplete batches, and verifies a post-reopen source write.

The snapshot's exact concurrent-write cutoff is intentionally not assumed. A batch may or may not be present depending on when SQLite's online backup captured it; if present, both rows must be present.

## Mac / iOS Simulator evidence (not Gate 1)

Recorded 2026-12-18 on iPhone 18 Pro Simulator (iOS 27.3), `expo-sqlite` 58.0.19, development build via Device Hub:

| Run | Result | Notes |
|---|---|---|
| Pre-fix | 2/3 fail | `Error code 1: unknown database mylife-wal-poc-source.db` (file name used as schema name) |
| Post-fix #1 | 9/9 pass | Started `2026-12-17T23:11:51.224Z` |
| Post-fix #2 | 9/9 pass | Started `2026-12-17T23:12:16.658Z` |
| Post-fix #3 | 9/9 pass | Started `2026-12-17T23:12:28.131Z` |
| Post-fix #4+ | 9/9 pass | Additional consecutive simulator runs |

After the harness runs, the Today dashboard still opened with existing local data visible (routines/capture tiles). POC DBs only.

Simulator success does **not** satisfy Gate 1. Physical iPhone evidence remains required.

## Gate 1 status

User-approved to proceed with Batch A without physical-iPhone Gate 1 evidence (2026-12-18). Physical revalidation remains recommended before relying on production backups.

## Physical iPhone validation still required

Run the tool repeatedly in a development build on the target iPhone. Record:
- Date/time, iPhone model, iOS version, app commit/build and Expo SQLite version.
- At least 10 consecutive successful runs.
- Repeat after app background → foreground.
- Repeat while backgrounding during a run; record whether the operation completes or fails cleanly.
- Confirm the regular app still opens and existing user data remains unchanged.

Do not mark Gate 1 passed until the physical-device evidence is reviewed. This harness does not claim to simulate process termination or guarantee background execution.

## Safety boundary

No encryption, archive, file export, restore, retention, scheduled backup, cloud access or production backup UI is implemented here. No dependency or database schema migration is added.
