# MyLife Data Export & Import (v1)

**Status:** Portable JSON interchange for user-owned data. This is **not** the encrypted `.mylife` backup format.  
**Export format version:** `1` (independent of SQLite `user_version`)  
**Current database schema version expected in new exports:** `13`

## Purpose

- Move complete MyLife domain data between devices via a versioned JSON file.
- Support a future web companion that imports the same file (initially read-only).
- Keep SQLite as the on-device source of truth.

## Envelope

```json
{
  "format": "mylife-export",
  "formatVersion": 1,
  "exportedAt": "2026-12-18T10:00:00.000Z",
  "appVersion": "0.1.0",
  "databaseSchemaVersion": 13,
  "timezone": "Europe/Berlin",
  "data": {
    "preferences": {},
    "routines": [],
    "routineSchedules": [],
    "routineCompletions": [],
    "routineDayMarks": [],
    "books": [],
    "readingSessions": [],
    "bookJournalEntries": [],
    "quickCaptures": [],
    "expenseCategories": [],
    "expenseTransactions": [],
    "budgets": [],
    "quickTasks": [],
    "todayPriorities": [],
    "wisdomEntries": [],
    "personalMilestones": [],
    "dailyReflections": [],
    "attachments": []
  }
}
```

JSON uses camelCase. SQLite columns remain snake_case; mapping happens only at the export/import boundary.

## Compatibility

| Rule | Behaviour |
|------|-----------|
| `format` | Must be exactly `mylife-export` |
| `formatVersion` | Must be `1` (unsupported versions are rejected) |
| `databaseSchemaVersion` | Must be an integer `>= 1` and `<=` the app’s `DATABASE_VERSION` |
| Duplicate IDs inside the file | Rejected during validation |
| Missing referenced cover bytes | Rejected (export also fails if a `cover_path` file is missing) |

## Included preferences (`data.preferences`)

Only these `app_meta` keys:

- `reading_weekly_target_pages`
- `routine_notifications_enabled`
- `routine_quiet_hours_enabled`
- `routine_quiet_hours_start`
- `routine_quiet_hours_end`

## Explicitly excluded

- Backup passphrase / Keychain secrets
- `backup_history`, `backup_state`
- `routine_notification_schedule_ids` (device-local notification IDs)
- Widget App Group snapshots
- Absolute `file://` URIs

## Attachments

Each book cover referenced by `books[].coverPath` is packaged as:

```json
{
  "path": "book-covers/<bookId>/cover-….jpg",
  "mimeType": "image/jpeg",
  "sizeBytes": 12345,
  "sha256": "<64 hex>",
  "contentBase64": "…"
}
```

Paths must stay relative under `book-covers/`. Checksums are verified on import.

## Money

`expenseTransactions` and `budgets` store `amountMinor` (positive integer) and `currency` (`EUR` | `INR`). Currencies are never summed together.

## Import modes

1. **Preview / dry-run** — validate and report `wouldImport` / `wouldSkip` / `wouldReject` without writes.
2. **Merge (default)** — insert missing primary keys; skip existing IDs; reject broken relationships; never delete existing rows.
3. **Replace all** — requires explicit destructive confirmation; one SQLite transaction replaces portable domain tables and preference keys; leaves encrypted-backup tables and Keychain alone. Rollback restores the previous database state on failure.

## Field map (summary)

| Collection | Primary key | Notable fields |
|------------|-------------|----------------|
| routines | id | name, dailyTarget, isActive, startDate, endDate |
| routineSchedules | id | routineId, localTime, weekdaysMask |
| routineCompletions | id | routineId, localDate, completedAt, note |
| routineDayMarks | routineId + localDate | mark (`rest`\|`skipped`), note |
| books | id | title, coverPath, status, pages, rating |
| readingSessions | id | bookId, sessionDate, pagesRead |
| bookJournalEntries | id | bookId, type, content, pageReference |
| quickCaptures | id | content, type, status, convertedTaskId, convertedKind |
| expenseCategories | id | name, type, isBuiltin, isArchived |
| expenseTransactions | id | amountMinor, currency, categoryId, occurredOn |
| budgets | id | categoryId, currency, month, amountMinor |
| quickTasks | id | title, description, dueDate, priority, isCompleted |
| todayPriorities | taskId | localDate, sortOrder |
| wisdomEntries | id | kind, content, language, bookId, isFavorite |
| personalMilestones | id | title, category, progress, status |
| dailyReflections | localDate | wentWell, improve, learned, notes |

## Relation to encrypted backup

Encrypted create/restore and daily BackgroundTask scheduling are a separate recovery path. Portable export must not modify backup crypto, retention, or Keychain behaviour.
