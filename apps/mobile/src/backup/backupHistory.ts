import type { SQLiteDatabase } from "expo-sqlite";

export async function initializeBackupHistory(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS backup_history (
      id TEXT PRIMARY KEY NOT NULL,
      created_at TEXT NOT NULL,
      local_date TEXT NOT NULL,
      file_name TEXT NOT NULL UNIQUE,
      size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
      kind TEXT NOT NULL CHECK (kind IN ('daily'))
    );
    CREATE INDEX IF NOT EXISTS idx_backup_history_created
      ON backup_history(kind, created_at DESC);
    CREATE TABLE IF NOT EXISTS backup_state (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}
