import type { SQLiteDatabase } from "expo-sqlite";

const DATABASE_VERSION = 2;

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  const result = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version"
  );
  const currentVersion = result?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (currentVersion < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS quick_captures (
          id TEXT PRIMARY KEY NOT NULL,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'thought'
            CHECK (type IN ('idea', 'thought', 'quote', 'task', 'bookNote')),
          captured_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'inbox'
            CHECK (status IN ('inbox', 'processed', 'archived'))
        );

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '1');
      `);
    }

    if (currentVersion < 2) {
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_quick_captures_status_captured_at
          ON quick_captures(status, captured_at DESC);

        CREATE INDEX IF NOT EXISTS idx_quick_captures_type_captured_at
          ON quick_captures(type, captured_at DESC);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '2');
      `);
    }

    await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
  });
}
