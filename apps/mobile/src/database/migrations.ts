import type { SQLiteDatabase } from "expo-sqlite";

const DATABASE_VERSION = 3;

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

    if (currentVersion < 3) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS routines (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          category TEXT,
          daily_target INTEGER NOT NULL DEFAULT 1
            CHECK (daily_target >= 1 AND daily_target <= 100),
          is_active INTEGER NOT NULL DEFAULT 1
            CHECK (is_active IN (0, 1)),
          start_date TEXT,
          end_date TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
        );

        CREATE TABLE IF NOT EXISTS routine_schedules (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_time TEXT NOT NULL
            CHECK (
              length(local_time) = 5
              AND local_time GLOB '[0-2][0-9]:[0-5][0-9]'
              AND substr(local_time, 1, 2) BETWEEN '00' AND '23'
            ),
          weekdays_mask INTEGER NOT NULL DEFAULT 127
            CHECK (weekdays_mask >= 1 AND weekdays_mask <= 127),
          created_at TEXT NOT NULL,
          UNIQUE (routine_id, local_time, weekdays_mask)
        );

        CREATE TABLE IF NOT EXISTS routine_completions (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          completed_at TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_routines_active_name
          ON routines(is_active, name);

        CREATE INDEX IF NOT EXISTS idx_routine_schedules_routine
          ON routine_schedules(routine_id, local_time);

        CREATE INDEX IF NOT EXISTS idx_routine_completions_routine_date
          ON routine_completions(routine_id, local_date);

        CREATE INDEX IF NOT EXISTS idx_routine_completions_date
          ON routine_completions(local_date);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '3');
      `);
    }

    await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
  });
}
