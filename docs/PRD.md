# MyLife Product Requirements — v1.0

## Vision
A local-first, widget-first personal data ecosystem for iPhone. Widgets are the primary glanceable experience; the companion app is for entry, configuration and detailed history.

## Principles
- KISS; one useful job per widget.
- Offline-first; SQLite on iPhone is the v1 source of truth.
- User-owned, portable data.
- Reliable backups and recovery are foundational.
- Avoid duplicating native iOS capabilities.
- No backend or account system in v1.

## v1 scope and priority
1. Data foundation, backup and recovery (P0).
2. Routine & Reminders.
3. Reading Tracker.
4. Quick Capture.
5. Expense Tracker.
6. Quick Tasks.
7. Random Wisdom.
8. Year in Review.
9. Personal Milestones.

Weekly Reflection and Personal Memories are deferred.

## Feature boundaries
- Routine & Reminders: schedules, local notifications, completion logs, daily-target-based streaks and glanceable routine widgets. iOS delivery and background execution are not exact-time guarantees.
- Reading Tracker: books, reading sessions, progress, notes, quotes, page references, characters and reading statistics.
- Quick Capture: fast capture of ideas, thoughts, quotes, tasks and book notes.
- Expense Tracker: lightweight income/expense ledger, EUR default, INR support, budgets and spending summaries. Categories are managed in Settings and shared across family members. No bank sync or investment tracking.
- Quick Tasks: tiny today/upcoming list. No projects, subtasks, dependencies, Kanban or team workflows.
- Random Wisdom: user-curated quotes and lessons, including Tamil literature and book-linked quotes.
- Year in Review: derived summaries from existing module data; no duplicate data entry.
- Personal Milestones: meaningful goals and achievements with optional dates/progress.

## Widgets
Small, medium and large variants only where each size adds value. Widgets must be glanceable, have useful empty states, deep-link to details and tolerate WidgetKit refresh scheduling. Avoid miniature app interfaces.

## Data and backup
- Persistent local SQLite database.
- Safe, WAL-aware consistent snapshots.
- Archive database, attachments, manifest and checksums.
- Verify before reporting success.
- Keep seven latest successful daily backups in app-local Documents storage.
- Prune only after a newer archive has been verified and persisted.
- Manual backup and restore; safety backup before restore.
- Register a best-effort iOS background backup task with a 24-hour minimum interval and check again on app launch/foreground when a passphrase is available in iOS Keychain; iOS controls actual execution.
- Show backup history and allow retained archives to be shared to Files / iCloud Drive.
- Distinguish local file creation from iCloud Drive sync availability; persistent iCloud folder bookmarks remain deferred.

## Future web app
The future web app is not part of v1. It will initially import a user-selected, versioned JSON export and display it read-only. Do not assume browser access to arbitrary iCloud Drive folders.

## Out of scope
Android, cloud database, authentication, automatic multi-device sync, web dashboard in v1, bank sync, investment tracker, clock, full task manager, AI assistant, social features, automatic receipt scanning and complex integrations.
