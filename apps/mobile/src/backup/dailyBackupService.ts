import * as FileSystem from "expo-file-system/legacy";
import type { SQLiteDatabase } from "expo-sqlite";
import { createEncryptedBackup, shareBackup } from "./backupService";
import { getRememberedPassphrase } from "./passphraseStore";

const APP_VERSION = "0.1.0";
const BACKUP_DIRECTORY = "MyLifeBackups";
const RETENTION_COUNT = 7;

export type DailyBackupRecord = {
  id: string;
  created_at: string;
  local_date: string;
  file_name: string;
  size_bytes: number;
};

export type DailyBackupResult =
  | { status: "created"; record: DailyBackupRecord }
  | { status: "already-attempted" }
  | { status: "passphrase-not-saved" };

let inFlight: Promise<DailyBackupResult> | null = null;

function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function backupDirectory(): string {
  if (!FileSystem.documentDirectory) throw new Error("Persistent backup storage is unavailable");
  return `${FileSystem.documentDirectory}${BACKUP_DIRECTORY}/`;
}

async function ensureBackupDirectory(): Promise<string> {
  const directory = backupDirectory();
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  return directory;
}

async function pruneOldBackups(db: SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<DailyBackupRecord>(
    "SELECT id, created_at, local_date, file_name, size_bytes FROM backup_history WHERE kind = 'daily' ORDER BY created_at DESC"
  );
  for (const expired of rows.slice(RETENTION_COUNT)) {
    const uri = `${backupDirectory()}${expired.file_name}`;
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
      await db.runAsync("DELETE FROM backup_history WHERE id = ?", expired.id);
    } catch (error) {
      // Retention is deliberately non-destructive: keep the history row if file removal fails.
      console.warn("[MyLife] Could not prune expired backup:", expired.file_name, error);
    }
  }
}

async function createDailyBackup(db: SQLiteDatabase, passphrase: string): Promise<DailyBackupRecord> {
  const { uri, manifest } = await createEncryptedBackup(passphrase, APP_VERSION);
  const createdAt = new Date(manifest.createdAt);
  const localDate = localDateKey(createdAt);
  const fileName = `mylife-daily-${localDate}-${createdAt.getTime()}.mylife`;
  let destination: string | null = null;
  let recordPersisted = false;

  try {
    const directory = await ensureBackupDirectory();
    destination = `${directory}${fileName}`;
    await FileSystem.copyAsync({ from: uri, to: destination });
    const info = await FileSystem.getInfoAsync(destination);
    if (!info.exists || !("size" in info) || typeof info.size !== "number" || info.size <= 0) {
      throw new Error("The completed daily backup could not be verified in persistent storage");
    }

    const record: DailyBackupRecord = {
      id: fileName,
      created_at: manifest.createdAt,
      local_date: localDate,
      file_name: fileName,
      size_bytes: info.size
    };
    await db.runAsync(
      "INSERT INTO backup_history (id, created_at, local_date, file_name, size_bytes, kind) VALUES (?, ?, ?, ?, ?, 'daily')",
      record.id, record.created_at, record.local_date, record.file_name, record.size_bytes
    );
    recordPersisted = true;
    await pruneOldBackups(db);
    return record;
  } catch (error) {
    if (destination && !recordPersisted) {
      await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => undefined);
    }
    throw error;
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}
/** Best-effort once-per-local-day attempt. iOS does not guarantee background execution. */
async function performDailyBackup(db: SQLiteDatabase, passphrase: string): Promise<DailyBackupRecord> {
  const record = await createDailyBackup(db, passphrase);
  await db.runAsync(
    "INSERT INTO backup_state (key, value) VALUES ('last_success_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    record.created_at
  );
  return record;
}

/** Best-effort once-per-local-day attempt. iOS does not guarantee background execution. */
export function runDailyBackupIfDue(db: SQLiteDatabase): Promise<DailyBackupResult> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const passphrase = await getRememberedPassphrase();
    if (!passphrase) return { status: "passphrase-not-saved" } as const;

    const today = localDateKey();
    const state = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM backup_state WHERE key = 'last_attempt_local_date'"
    );
    if (state?.value === today) return { status: "already-attempted" } as const;

    await db.runAsync(
      "INSERT INTO backup_state (key, value) VALUES ('last_attempt_local_date', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      today
    );
    const record = await performDailyBackup(db, passphrase);
    return { status: "created", record } as const;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** User-triggered retry; bypasses the once-per-day guard but still uses the Keychain passphrase. */
export async function runDailyBackupNow(db: SQLiteDatabase): Promise<DailyBackupRecord> {
  const passphrase = await getRememberedPassphrase();
  if (!passphrase) throw new Error("Save your passphrase in the Remember option before running an automatic backup.");
  const record = await performDailyBackup(db, passphrase);
  await db.runAsync(
    "INSERT INTO backup_state (key, value) VALUES ('last_attempt_local_date', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    localDateKey()
  );
  return record;
}

export async function listDailyBackups(db: SQLiteDatabase): Promise<DailyBackupRecord[]> {
  const records = await db.getAllAsync<DailyBackupRecord>(
    "SELECT id, created_at, local_date, file_name, size_bytes FROM backup_history WHERE kind = 'daily' ORDER BY created_at DESC"
  );
  const available: DailyBackupRecord[] = [];
  for (const record of records) {
    const info = await FileSystem.getInfoAsync(`${backupDirectory()}${record.file_name}`);
    if (info.exists) available.push(record);
    else await db.runAsync("DELETE FROM backup_history WHERE id = ?", record.id);
  }
  return available;
}

export async function getLastDailyBackupSuccess(db: SQLiteDatabase): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM backup_state WHERE key = 'last_success_at'"
  );
  return row?.value ?? null;
}

export async function shareDailyBackup(record: DailyBackupRecord): Promise<void> {
  const uri = `${backupDirectory()}${record.file_name}`;
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new Error("This backup file is no longer available on this device");
  await shareBackup(uri);
}
