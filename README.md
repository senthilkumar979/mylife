# MyLife

A local-first, widget-first personal data app for iPhone.

## Product principles

- iPhone-first; widgets are a primary experience.
- Offline-first with SQLite as the local source of truth.
- User-owned, portable data with verified iCloud Drive backups.
- Future web companion reads versioned exports; no backend or cloud sync in v1.
- Keep the product deliberately small.

## Current implementation status

This repository is being bootstrapped. The first milestone is the mobile app shell and a durable SQLite foundation. Native WidgetKit integration will be validated as a separate proof-of-concept gate. Backup and restore requirements are documented but not implemented.

## Requirements

- macOS
- Node.js LTS (SDK 58 requires Node.js 22.13 or newer)
- Xcode compatible with the selected Expo SDK
- iPhone or iOS Simulator

## Bootstrap

The mobile app is under `apps/mobile`.

```bash
cd apps/mobile
npm install
npx expo start
```

For native iOS development, use a development build and Xcode. Expo Go is not the final runtime for the WidgetKit integration.

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Backup and restore design](docs/BACKUP_RESTORE_DESIGN.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [AI design and implementation principles](docs/AI_DESIGN_PRINCIPLES.md)
- [AI contributor entry point](AGENTS.md)

## Status

No cloud backend, authentication, Android app, investment tracker, clock or full task-management system is planned for v1.
