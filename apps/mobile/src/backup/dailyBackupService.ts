import * as FileSystem from "expo-file-system/legacy";
import type { SQLiteDatabase } from "expo-sqlite";
import { createEncryptedBackupUnlocked, shareBackup } from "./backupService";
import { tryWithBackupLock } from "./backupLock";
import { localDateKeyFromDate, selectExpiredBackupIds } from "./format";
import { readRememberedPassphrase } from "./passphraseStore";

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
  | { status: "passphrase-not-saved" }
  | { status: "passphrase-unavailable"; reason: string }
  | { status: "busy" };

function backupDirectory(): string {
  if (!FileSystem.documentDirectory) throw new Error("Persistent backup storage is unavailable");
  return \`\${FileSystem.documentDirectory}\${BACKUP_DIRECTORY}/\`;
}

async function ensureBackupDirectory(): Promise<string> {
  const directory = backupDirectory();
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  return directory;
}

async function setBackupState(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    "INSERT INTO backup_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value
  );
}

async function getBackupState(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM backup_state WHERE key = ?",
    key
  );
  return row?.value ?? null;
}

async function clearBackupState(db: SQLiteDatabase, key: string): Promise<void> {
  await db.runAsync("DELETE FROM backup_state WHERE key = ?", key);
}

/** Prune by seven distinct successful local_date slots (newest file kept per day). */
export async function pruneOldBackups(db: SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<DailyBackupRecord>(
    "SELECT id, created_at, local_date, file_name, size_bytes FROM backup_history WHERE kind = 'daily' ORDER BY created_at DESC"
  );
  const expiredIds = new Set(selectExpiredBackupIds(rows, RETENTION_COUNT));
  for (const expired of rows.filter(row => expiredIds.has(row.id))) {
    const uri = \`\${backupDirectory()}\${expired.file_name}\`;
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
  // Lock is already held by runDailyBackupIfDue / runDailyBackupNow.
  const { uri, manifest } = await createEncryptedBackupUnlocked(passphrase, APP_VERSION);
  const createdAt = new Date(manifest.createdAt);
  const localDate = manifest.createdLocalDate ?? localDateKeyFromDate(createdAt);
  const fileName = \`mylife-daily-\${localDate}-\${createdAt.getTime()}.mylife\`;
  let destination: string | null = null;
  let recordPersisted = false;

  try {
    const directory = await ensureBackupDirectory();
    destination = \`\${directory}\${fileName}\`;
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

async function recordSuccess(db: SQLiteDatabase, record: DailyBackupRecord): Promise<void> {
  await setBackupState(db, "last_success_at", record.created_at);
  await setBackupState(db, "last_success_local_date", record.local_date);
  await clearBackupState(db, "last_error");
}

async function recordFailure(db: SQLiteDatabase, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  await setBackupState(db, "last_error", message.slice(0, 500));
}

async function performDailyBackup(db: SQLiteDatabase, passphrase: string): Promise<DailyBackupRecord> {
  try {
    const record = await createDailyBackup(db, passphrase);
    await recordSuccess(db, record);
    return record;
  } catch (error) {
    await recordFailure(db, error);
    throw error;
  }
}

async function hasSucceededToday(db: SQLiteDatabase, today: string): Promise<boolean> {
  const successDate = await getBackupState(db, "last_success_local_date");
  if (successDate === today) return true;
  // Migrate older installs that only stamped last_success_at.
  const successAt = await getBackupState(db, "last_success_at");
  if (!successAt) return false;
  const parsed = Date.parse(successAt);
  if (!Number.isFinite(parsed)) return false;
  return localDateKeyFromDate(new Date(parsed)) === today;
}

/** Best-effort once-per-successful-local-day run. iOS does not guarantee background execution. */
export async function runDailyBackupIfDue(db: SQLiteDatabase): Promise<DailyBackupResult> {
  try {
    return await tryWithBackupLock(async () => {
      const passphraseResult = await readRememberedPassphrase();
      if (passphraseResult.status === "missing") return { status: "passphrase-not-saved" } as const;
      if (passphraseResult.status === "unavailable") {
        return { status: "passphrase-unavailable", reason: passphraseResult.reason } as const;
      }

      const today = localDateKeyFromDate();
      if (await hasSucceededToday(db, today)) return { status: "already-attempted" } as const;

      const record = await performDailyBackup(db, passphraseResult.passphrase);
      return { status: "created", record } as const;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already in progress")) {
      return { status: "busy" } as const;
    }
    throw error;
  }
}

/** User-triggered retry; bypasses the once-per-day success guard but still uses the Keychain passphrase. */
export async function runDailyBackupNow(db: SQLiteDatabase): Promise<DailyBackupRecord> {
  return tryWithBackupLock(async () => {
    const passphraseResult = await readRememberedPassphrase();
    if (passphraseResult.status === "missing") {
      throw new Error("Save your passphrase in the Remember option before running an automatic backup.");
    }
    if (passphraseResult.status === "unavailable") {
      throw new Error(\`Remembered passphrase is unavailable: \${passphraseResult.reason}\`);
    }
    return performDailyBackup(db, passphraseResult.passphrase);
  });
}

export async function listDailyBackups(db: SQLiteDatabase): Promise<DailyBackupRecord[]> {
  const records = await db.getAllAsync<DailyBackupRecord>(
    "SELECT id, created_at, local_date, file_name, size_bytes FROM backup_history WHERE kind = 'daily' ORDER BY created_at DESC"
  );
  const available: DailyBackupRecord[] = [];
  for (const record of records) {
    const info = await FileSystem.getInfoAsync(\`\${backupDirectory()}\${record.file_name}\`);
    if (info.exists) available.push(record);
    else await db.runAsync("DELETE FROM backup_history WHERE id = ?", record.id);
  }
  return available;
}

export async function getLastDailyBackupSuccess(db: SQLiteDatabase): Promise<string | null> {
  return getBackupState(db, "last_success_at");
}

export async function getLastDailyBackupError(db: SQLiteDatabase): Promise<string | null> {
  return getBackupState(db, "last_error");
}

export async function shareDailyBackup(record: DailyBackupRecord): Promise<void> {
  const uri = \`\${backupDirectory()}\${record.file_name}\`;
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new Error("This backup file is no longer available on this device");
  await shareBackup(uri);
}

/**
 * Delete one app-local daily archive. Only filenames generated by MyLife are accepted;
 * a user-exported copy in Files/iCloud Drive is a separate file and is never touched.
 */
export async function deleteDailyBackup(db: SQLiteDatabase, record: DailyBackupRecord): Promise<void> {
  return tryWithBackupLock(async () => {
    if (
      record.id !== record.file_name ||
      !/^mylife-daily-\\d{4}-\\d{2}-\\d{2}-\\d+\\.mylife$/.test(record.file_name)
    ) {
      throw new Error("This backup record has an invalid local filename");
    }

    const uri = \`\${backupDirectory()}\${record.file_name}\`;
    await FileSystem.deleteAsync(uri, { idempotent: true });
    await db.runAsync("DELETE FROM backup_history WHERE id = ? AND kind = 'daily'", record.id);
  });
}
