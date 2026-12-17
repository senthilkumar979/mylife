# MyLife implementation plan

## Milestone 1 — Mobile and persistence foundation

- [x] Initialise repository.
- [x] Add Expo SDK 58 TypeScript app shell.
- [x] Add SQLite migration v1 and a test repository.
- [x] Add migration v2 indexes for capture status/date and type/date queries.
- [x] Generate opaque capture IDs with SQLite `randomblob(16)`; remove the non-cryptographic JavaScript fallback.
- [x] Add GitHub Actions validation for dependency installation, TypeScript typecheck and Expo SDK dependency diagnostics on mobile pull requests and main pushes.\n- [ ] Install dependencies and run typecheck on the developer Mac; fix any issues reported by CI.
- [ ] Verify save/load after app restart on a physical iPhone.
- [x] Select Expo Widgets for the iOS WidgetKit extension; configure the MyLife App Group and initial Today widget target.
- [ ] Build and verify the Expo Widgets native target on the developer Mac; keep Android widgets disabled.
- [ ] Connect the widget to a compact, read-only App Group snapshot derived from SQLite; verify refresh after app data changes.
- [ ] Add versioned JSON export and browser import smoke test.

### Validation gate

The code changes above are committed, but they are not yet runtime-validated. Do not mark the dependency, typecheck, persistence, or native-widget items complete until they have been tested on the Mac and iPhone.

## Milestone 2 — Backup and restore

- [x] Define backup and restore requirements, verification sequence, retention, restore safety, and acceptance criteria.
- [x] Decide archive encryption direction: user-managed passphrase, Argon2id-derived 256-bit key, XChaCha20-Poly1305 Secretstream; key recovery is intentionally impossible if the passphrase is lost.
- [x] Research and document candidate APIs for SQLite snapshots, iOS directory access, libsodium, and Keychain.
- [ ] POC WAL-safe snapshot using `SQLite.backupDatabaseAsync()` with active WAL writes.
- [ ] Gate 0: install dependencies, typecheck and build/run the SDK 58 iOS development app on a physical iPhone.
- [ ] POC a local iOS-only Expo Modules API 1.0 wrapper around pinned upstream libsodium; prove native linking with a version diagnostic, then Argon2id and Secretstream file round trips. Do not use Expo Modules API 2.0 (SDK 59+) or adopt an unverified third-party binding.
- [ ] Cross-test native Secretstream against libsodium-wrappers-sumo browser fixtures; benchmark on a physical iPhone. Keep one-shot XChaCha20-Poly1305 as a measured fallback only.
- [ ] POC Keychain retrieval after first unlock during background execution; explicitly choose and document either SecureStore migration semantics or a reviewed native device-only Keychain policy.
- [ ] POC persistent iCloud Drive directory access using a native security-scoped bookmark and coordinated writes.
- [ ] Select and test bounded-memory archive/compression and checksum libraries.
- [ ] Implement verified manual backup.
- [ ] Implement safe restore with pre-restore safety backup.
- [ ] Implement seven-successful-daily-backup retention.
- [ ] Add best-effort automatic backup scheduling and launch-time freshness check.

See [Backup and Restore Design](BACKUP_RESTORE_DESIGN.md), [Backup Feasibility Spike](BACKUP_FEASIBILITY_SPIKE.md), [Consolidated Backup POC Plan](BACKUP_POC_PLAN.md), and [Backup Encryption Format Decision](BACKUP_ENCRYPTION_DECISION.md). Research is documented; no backup or restore code is implemented yet.

## Milestone 3 — Quick Capture

- [x] Add capture types: idea, thought, quote, task and book note.
- [x] Add inbox and processed views.
- [x] Add mark processed, return to inbox and archive actions.
- [ ] Validate create/update/list flows on an iPhone and confirm persistence after restart.

## Milestone 4 — Routine & Reminders

- [x] Add routines, schedules and completion-log schema (database migration v3).
- [x] Add repository operations for routine creation, activation, schedules, completions and daily-target progress.
- [ ] Validate migration from v2 and all repository operations on iPhone.
- [x] Correct date/time validation patterns and tighten SQLite's reminder-hour constraint for new databases.
- [x] Add routine management UI: create, edit, activate/pause, schedule add/remove and daily completion logging.
- [x] Add daily progress display based on logged completions.
- [x] Add repository and UI support for editing an existing reminder schedule without creating a duplicate.
- [ ] Validate UI and repository flows on a physical iPhone.
- [x] Add an initial Expo SDK 58 local-notification integration with explicit permission opt-in and repeating weekday calendar triggers.
- [ ] Validate scheduling, rescheduling, pause/delete cleanup, timezone travel behaviour and iOS pending-request capacity on a physical iPhone.
- [x] Add configurable quiet hours with overnight-range support; reminders inside the quiet window are skipped rather than delayed.
- [ ] Validate quiet-hour boundary cases and notification rescheduling on a physical iPhone.
- [x] Derive current and best routine streaks from completion logs; show per-routine streaks and the active-routine personal best on Today.

Notification delivery and background execution must remain best-effort; do not promise exact-time delivery.

## Milestone 5 — Reading Tracker

- [x] Add SQLite v4 schema for books, reading sessions and book journal entries.
- [x] Add repository operations for book creation/listing, progress sessions, status and journal entries.
- [x] Add initial Reading screen and Today dashboard navigation.
- [ ] Validate migration from v3, reading progress calculations and journal persistence on a physical iPhone.
- [x] Add book editing, deletion with dependent-history warning, search and status filters.
- [x] Add genre, language, ISBN and 1–5 rating metadata.
- [x] Add derived reading statistics: books completed, currently reading, pages and time this month/year, and six-month activity.
- [ ] Validate v4 migration, metadata edits, deletion cascades, search/filter, reading insights, weekly goal boundaries and journal CRUD on a physical iPhone.
- [x] Add journal entry editing and confirmed deletion; update timestamps on edits.
- [x] Add reading-session editing and confirmed deletion; recalculate page progression and book status from the remaining chronological session history.
- [x] Reject new reading sessions dated before the latest existing session; use the session editor for historical date corrections.
- [ ] Validate session edits/deletes, chronological ordering, page correction constraints, transaction rollback and recalculated insights on a physical iPhone.
- [x] Add SQLite v5 migration for relative book cover attachment paths.
- [x] Add local persistent cover storage, photo selection, replacement/removal and library thumbnails.
- [ ] Validate v5 migration, photo picker, cover persistence after restart, replacement/removal and book deletion cleanup on a physical iPhone.
- [x] Add a configurable weekly page target stored locally in app_meta; derive weekly progress from session logs.
- [x] Expose all journal entry types: notes, quotes, characters, lessons, observations and summaries.

## Milestone 6 — Expense Tracker

- [x] Add SQLite v6 schema for expense categories and income/expense transactions.
- [x] Seed a small set of built-in income and expense categories.
- [x] Store monetary values as positive integer minor units with an explicit EUR or INR currency; do not combine currencies in totals.
- [x] Add local category and transaction repository operations, date validation and per-currency period summaries.
- [x] Add the first Expense screen with income/expense entry, EUR/INR selection, category selection and recent activity.
- [ ] Validate v5→v6 migration, exact decimal parsing, category/type constraints, transaction persistence, date boundaries and per-currency summaries on a physical iPhone.
- [x] Add transaction editing and confirmed deletion.
- [x] Add current-month income/expense totals and category breakdowns, keeping EUR and INR totals separate.
- [x] Add category-specific monthly budgets with separate EUR/INR limits and transaction-derived utilisation.
- [x] Add custom income/expense category creation and archive actions; archived categories remain attached to historical transactions.
- [ ] Validate v6→v7 migration, budget upsert/uniqueness, category archive behaviour, overspend calculations and month boundaries on a physical iPhone.
- [x] Add previous/next month navigation for transaction history, summaries, category breakdowns and budgets.
- [x] Add same-currency spending comparison with the immediately previous calendar month.
- [ ] Validate month navigation, leap-year/month-end boundaries, transaction date filtering, and EUR/INR comparisons on a physical iPhone.
- [x] Add full selected-month CSV export with original currency, category, notes and stable transaction IDs.
- [x] Use UTF-8 BOM and CRLF for spreadsheet compatibility; escape CSV fields and mitigate spreadsheet formula injection in text fields.
- [x] Share the generated CSV through the native iOS share sheet; no server or account required.
- [x] Export any inclusive custom date range using the same CSV schema and currency-preserving format.
- [ ] Validate Expo Sharing/file-system compatibility, CSV content and escaping, large exports, date-range boundaries, and Save to Files on a physical iPhone.

## Milestone 7 — Quick Tasks

- [x] Add SQLite v8 task table with optional due date, priority and completion timestamps.
- [x] Add local task creation, Today/Upcoming/All-open listing, completion toggle and deletion.
- [x] Add a focused Quick Tasks screen and navigation entry.
- [ ] Validate v7→v8 migration, date validation, task persistence, view boundaries, completion/reopen and deletion on a physical iPhone.

## Milestone 8 — Random Wisdom

- [x] Add SQLite v9 schema for saved quotes, Thirukkural entries and personal lessons.
- [x] Add local create, edit, search, favourite and delete repository operations.
- [x] Add optional source attribution, language, translation, explanation and book linkage.
- [x] Add Random Wisdom collection screen, dashboard entry and navigation.
- [ ] Validate v8→v9 migration, CRUD, search, favourites, book deletion behaviour and persistence after restart on a physical iPhone.
- [ ] Review long Tamil text rendering, accessibility, keyboard behaviour and six/seven-tab navigation on a physical iPhone.

## Milestone 9 — Year in Review

- [x] Add derived yearly aggregates for routine completions, reading, tasks, wisdom, quick captures and expense transactions.
- [x] Keep EUR and INR income/expense totals separate; do not calculate a cross-currency net worth or combined total.
- [x] Add year selection and a read-only Year in Review screen reachable from Today.
- [ ] Validate year boundaries, timezone handling, empty years, completed-task timestamps, book completion dates and EUR/INR totals on a physical iPhone.
- [ ] Confirm every statistic is labelled as recorded MyLife activity, not a complete account of the user's year.

## Milestone 10 — Personal Milestones

- [x] Add SQLite v10 schema for personal milestones with category, target date, progress and lifecycle status.
- [x] Add local create, edit, list, pause, resume, cancel and delete operations.
- [x] Add target-date countdown/overdue labels and progress display.
- [x] Add dedicated screen and Today dashboard entry.
- [ ] Validate v9→v10 migration, date validation, progress/status transitions, persistence and target-date boundaries on a physical iPhone.
- [ ] Review accessibility, date entry UX and navigation crowding on a physical iPhone.

## Navigation refinement

- [x] Reduce persistent bottom navigation to Today, Routines, Capture and More.
- [x] Move Reading, Expenses, Quick Tasks, Random Wisdom, Personal Milestones and Year in Review into a single More hub.
- [ ] Validate navigation state, back paths, safe-area layout and accessibility on physical iPhone sizes.

## Design and AI contribution foundation

- [x] Add shared design tokens and reusable surface/navigation components.
- [x] Add a local-first Today dashboard using routine progress and Quick Capture inbox data.
- [x] Add mandatory AI design and implementation guidance in `docs/AI_DESIGN_PRINCIPLES.md` and root `AGENTS.md`.
- [x] Migrate Routine and Quick Capture screen colours and page spacing to shared design tokens; add clearer labels to frequent controls.
- [ ] Complete broader shared component adoption, dark appearance, full accessibility audit and physical-device visual QA.

## Engineering rules

- The SQLite database in persistent app storage is the local source of truth.
- Do not use Expo Go as the final widget runtime.
- Keep WidgetKit access read-only where possible; prefer a compact App Group snapshot over direct shared-database writes.
- Do not claim iOS guarantees exact-time background execution or widget refresh.
- Do not add a backend, account system or cloud database in v1.
