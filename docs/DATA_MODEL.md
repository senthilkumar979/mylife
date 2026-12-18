# MyLife Data Model — v1.0

## Conventions
- UUID identifiers.
- UTC ISO-8601 timestamps in exports.
- Local-date fields use YYYY-MM-DD and an explicit timezone policy.
- Stable documented enum strings.
- Monetary values use decimal-safe storage, never binary floating point as the authoritative amount.
- Database schema version and export format version are independent.

## Entities
- Routine: name, description, category, active state, daily target, schedule, quiet hours, timestamps.
- RoutineCompletion: routineId, localDate, scheduledAt, completedAt, status, note.
- Book: title, author, optional relative `cover_path` attachment reference, totalPages, genre, language, ISBN, status, dates, rating.
- ReadingSession: bookId, startedAt, endedAt, startPage, endPage, pagesRead, duration.
- BookJournalEntry: bookId, type (note/quote/character/lesson/observation/summary), content, pageReference, optional person details.
- QuickCapture: type, content, capturedAt, optional book/task links, status.
- ExpenseTransaction: income/expense, exact amount, currency, category, occurredOn, optional payment/description/receipt, optional reporting amount and conversion provenance.
- ExpenseCategory: name, type, built-in/custom and archive state.
- Budget: optional category, amount, currency, period and date range.
- QuickTask: title, optional due date/time, priority, category, completion and timestamps.
- WisdomEntry: quote, author/source, language, translation, explanation, category, favourite state, optional book/page link.
- PersonalMilestone: title, description, category, target date, optional progress/target/unit, status and completion date.
- Attachment: relative path, MIME type, filename, size, checksum and creation timestamp.

## Expense Tracker v1 scope

Expense transactions record income or expense, a positive integer amount in minor currency units, explicit EUR or INR currency, optional category, optional description and local occurrence date. Amounts are never stored as floating-point values. Reporting groups by currency; EUR and INR must not be added together. Currency conversion and exchange-rate provenance are deferred until a separate, explicit conversion design is approved. Categories are typed as income or expense; built-in categories cannot be archived, while custom categories can be archived without deleting historical transactions. Monthly budgets are category-specific and keyed by category, currency and YYYY-MM month. Budget utilisation is derived from expense transactions for that category, currency and month; EUR and INR limits are never combined.

## Reading Tracker v1 scope

The first implementation stores book title, author, optional relative cover attachment path, total pages, current page, genre, language, ISBN, status, rating and start/completion dates. Reading sessions store local session date, page range, pages read, optional duration and note. Book journal entries support notes, quotes, lessons, observations, characters and summaries with optional page references.

## Derived values
Routine streaks, reading totals, expense aggregates, task counts, Year in Review and widget snapshots should be derived from source records and be safely rebuildable.

Routine streaks count consecutive local calendar dates on which the routine meets its daily target. If today is not complete yet, the current streak is anchored to yesterday so the streak does not reset at midnight before the user has had the day to complete it. Start/end dates bound the calculation. Since completion records do not snapshot the daily target, historical streaks are evaluated against the routine's current daily target; changing that target can therefore change historical streak results.

## Relationships
Routine → RoutineCompletion; Book → ReadingSession and BookJournalEntry; ExpenseCategory → ExpenseTransaction and Budget; WisdomEntry may reference Book; QuickCapture may reference Book or QuickTask; Attachment may be referenced by Book cover or receipt.

## Portable JSON envelope

See [DATA_EXPORT_IMPORT.md](DATA_EXPORT_IMPORT.md) for the authoritative v1 interchange contract, field maps, merge/replace import modes, and exclusions (Keychain, backup tables).

```json
{
  "format": "mylife-export",
  "formatVersion": 1,
  "exportedAt": "2026-12-18T10:00:00.000Z",
  "appVersion": "0.1.0",
  "databaseSchemaVersion": 13,
  "timezone": "Europe/Brussels",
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

Runtime validation lives in `apps/mobile/src/dataPortability/`. Database schema version and export `formatVersion` remain independent.

## Import validation
Validate format/version, entity schemas, unique IDs, references, enums, dates, attachment paths and checksums. Support dry-run preview, merge (skip duplicate IDs), and gated replace-all. Commit only inside a SQLite transaction; roll back on failure so existing user data is preserved. The first web importer is read-only and uses an explicit browser file picker.

Book cover files live under the app-owned persistent `book-covers/` directory. SQLite stores only a relative path; exports and backups must package the referenced image bytes and preserve that relative reference. Never export an app-container absolute URI.

## Open decisions
Timezone/travel policy for routine streaks; schedule normalization; rereading and page-correction semantics; currency minor-unit and rounding policy; backup encryption/recovery keys; attachment limits; App Group snapshot format.
