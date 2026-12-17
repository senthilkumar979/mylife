# SQLite WAL snapshot POC — Gate 1

This harness is developer-only and uses two isolated databases:
- `mylife-wal-poc-source.db`
- `mylife-wal-poc-snapshot.db`

It never opens or changes `mylife.db`, production migrations, or user records.

## Automated checks

The in-app tool:
1. Resets the two dedicated POC databases and their test table.
2. Enables WAL on the source and inserts 20 committed seed batches (two rows per transaction).
3. Runs 80 two-row transactions while `SQLite.backupDatabaseAsync()` snapshots the source.
4. Closes and reopens both databases.
5. Checks snapshot and source integrity, verifies every seed batch, rejects incomplete batches, and verifies a post-reopen source write.

The snapshot's exact concurrent-write cutoff is intentionally not assumed. A batch may or may not be present depending on when SQLite's online backup captured it; if present, both rows must be present.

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
