# MyLife Architecture — v1.0

## Proposed stack
- React Native + Expo + TypeScript.
- Native Swift/SwiftUI WidgetKit extension.
- SQLite via Expo SQLite.
- iOS App Groups for widget data exchange.
- iOS local notifications.
- iCloud Drive / Files for backups and exports.
- Versioned JSON interchange format for future web import.
- No backend in v1.

## Logical layers
1. Presentation: React Native screens and navigation.
2. Application services: feature use cases.
3. Domain: platform-neutral entities and rules.
4. Persistence: SQLite repositories and migrations.
5. Platform adapters: WidgetKit, App Groups, notifications and Files.

## Widget data access
Prototype a compact, read-only snapshot in the App Group container first. This avoids app/widget contention over the main SQLite database and keeps the widget extension's responsibilities narrow. Do not let the widget independently run schema migrations.

## Backup pipeline
1. Create a consistent SQLite snapshot using a supported SQLite backup/snapshot mechanism.
2. Check database integrity.
3. Include referenced attachments.
4. Generate manifest and checksums.
5. Create archive in temporary storage.
6. Re-open and verify archive, checksums and database.
7. Copy the verified archive into app-local Documents/MyLifeBackups.
8. Verify the persisted file exists and has the expected non-zero size.
9. Record success in SQLite backup history.
10. Only then prune beyond the seven most recent successful daily archives.
11. Expose history entries for sharing to Files / iCloud Drive; do not claim cloud sync.

Never blindly copy a live SQLite database file while WAL is active.

## Restore pipeline
Select archive → validate format and checksums → create safety backup → restore to staging database → integrity and relationship checks → safely replace active DB → rebuild widget snapshot and derived schedules → record result.

## iOS constraints
- WidgetKit controls refresh timing; immediate refresh is not guaranteed.
- Expo BackgroundTask uses iOS BGTaskScheduler; a 24-hour minimum interval is requested, but iOS controls actual execution and may defer or skip it. App-launch/foreground checks provide a fallback.
- Local notification delivery can be affected by authorization, Focus and system scheduling.
- Expo Go is not the final runtime for native WidgetKit work.

## Proof-of-concept gates
- Native Expo development build runs.
- App Group entitlement works on a physical iPhone.
- App writes a record and WidgetKit reads a shared snapshot.
- Local notification can be scheduled, changed and cancelled.
- Data persists through app/device restart.
- Backup snapshot is WAL-safe and restorable.
- JSON export loads in a basic browser page.

## Main risks
Expo/native integration, App Group entitlement configuration, SQLite WAL consistency, background scheduling variability, iCloud sync delay, encryption key recovery and future schema compatibility.


## Web companion boundary

The native mobile application remains local-first and SQLite-backed. The separately approved PWA under `apps/pwa` uses Firebase for two-member family sharing and cross-device synchronization. Its identity and data ownership model is documented in [PWA_ARCHITECTURE.md](PWA_ARCHITECTURE.md); do not introduce Firebase dependencies into the native app as part of PWA work.
