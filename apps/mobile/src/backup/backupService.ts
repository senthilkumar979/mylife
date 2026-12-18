import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as SQLite from "expo-sqlite";
import {
  CHUNK_SIZE,
  BACKUP_FORMAT_VERSION,
  BACKUP_MAGIC,
  canonicalAad,
  encodeUtf8Base64,
  validateManifest,
  type BackupManifest
} from "./format";
import {
  deriveKeyArgon2id,
  encryptFileSecretstream,
  decryptFileSecretstream,
  generateSaltBase64,
  MEMLIMIT_INTERACTIVE,
  OPSLIMIT_INTERACTIVE
} from "../../modules/mylife-sodium/src";
import { DATABASE_VERSION } from "../database/migrations";

const DB_NAME = "mylife.db";
const SNAPSHOT_NAME = "mylife-backup-snapshot.db";
const RESTORE_NAME = "mylife-restore-verified.db";
const SAFETY_NAME = "mylife-pre-restore-safety.db";

function requireCacheDir(): string {
  if (!FileSystem.cacheDirectory) throw new Error("Temporary file storage is unavailable");
  return FileSystem.cacheDirectory;
}

function dbDirectory(): string {
  const directory = SQLite.defaultDatabaseDirectory as string | null | undefined;
  if (!directory) throw new Error("SQLite database directory is unavailable");
  return directory.endsWith("/") ? directory : `${directory}/`;
}

function pathFromUri(uri: string): string {
  return uri.replace("file://", "");
}

async function createWalSnapshot(): Promise<string> {
  const source = await SQLite.openDatabaseAsync(DB_NAME);
  const destination = await SQLite.openDatabaseAsync(SNAPSHOT_NAME);
  try {
    await SQLite.backupDatabaseAsync({
      sourceDatabase: source,
      sourceDatabaseName: "main",
      destDatabase: destination,
      destDatabaseName: "main"
    });
    const integrity = await destination.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (integrity?.integrity_check !== "ok") {
      throw new Error(`Snapshot integrity failed: ${integrity?.integrity_check ?? "unknown"}`);
    }
  } finally {
    await destination.closeAsync();
    await source.closeAsync();
  }
  return `${dbDirectory()}${SNAPSHOT_NAME}`;
}

export async function createEncryptedBackup(passphrase: string, appVersion: string): Promise<{ uri: string; manifest: BackupManifest }> {
  if (!passphrase.trim()) throw new Error("Passphrase is required");
  const cache = requireCacheDir();
  const snapshotPath = await createWalSnapshot();
  const saltBase64 = await generateSaltBase64();
  const manifest: BackupManifest = {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: new Date().toISOString(),
    appVersion,
    schemaVersion: DATABASE_VERSION,
    databaseFileName: DB_NAME,
    payloadEncoding: "raw-sqlite",
    compression: "none",
    kdf: {
      algorithm: "argon2id",
      saltBase64,
      opsLimit: OPSLIMIT_INTERACTIVE,
      memLimit: MEMLIMIT_INTERACTIVE,
      keyBytes: 32
    },
    crypto: {
      construction: "crypto_secretstream_xchacha20poly1305",
      aadProfile: "manifest-canonical-v1"
    }
  };
  const aadBase64 = encodeUtf8Base64(canonicalAad(manifest));
  const keyBase64 = await deriveKeyArgon2id(passphrase, saltBase64, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);
  const cipherPath = `${pathFromUri(cache)}mylife-backup-payload.bin`;
  await FileSystem.deleteAsync(`file://${cipherPath}`, { idempotent: true });
  await encryptFileSecretstream(keyBase64, snapshotPath, cipherPath, aadBase64, CHUNK_SIZE);

  const stamp = manifest.createdAt.replace(/[:.]/g, "-");
  const outUri = `${cache}mylife-backup-${stamp}.json`;
  const cipherBase64 = await FileSystem.readAsStringAsync(`file://${cipherPath}`, {
    encoding: FileSystem.EncodingType.Base64
  });
  const portable = {
    magic: BACKUP_MAGIC,
    manifest,
    ciphertextBase64: cipherBase64
  };
  await FileSystem.writeAsStringAsync(outUri, JSON.stringify(portable), { encoding: FileSystem.EncodingType.UTF8 });
  return { uri: outUri, manifest };
}

export async function shareBackup(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is unavailable on this device");
  await Sharing.shareAsync(uri, {
    mimeType: "application/json",
    dialogTitle: "Export MyLife backup",
    UTI: "public.json"
  });
}

export async function pickBackupFile(): Promise<string> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "public.json", "*/*"],
    copyToCacheDirectory: true,
    multiple: false
  });
  if (result.canceled || !result.assets?.[0]?.uri) throw new Error("No backup file selected");
  return result.assets[0].uri;
}

export async function restoreEncryptedBackup(fileUri: string, passphrase: string): Promise<BackupManifest> {
  if (!passphrase.trim()) throw new Error("Passphrase is required");
  const raw = await FileSystem.readAsStringAsync(fileUri, { encoding: FileSystem.EncodingType.UTF8 });
  let parsed: { magic?: string; manifest?: unknown; ciphertextBase64?: string };
  try {
    parsed = JSON.parse(raw) as { magic?: string; manifest?: unknown; ciphertextBase64?: string };
  } catch {
    throw new Error("Backup file is not valid JSON");
  }
  if (parsed.magic !== BACKUP_MAGIC) throw new Error("Not a MyLife backup file");
  if (!parsed.ciphertextBase64) throw new Error("Backup ciphertext missing or incomplete");
  const manifest = validateManifest(parsed.manifest);
  if (manifest.schemaVersion > DATABASE_VERSION) {
    throw new Error(`Backup schema ${manifest.schemaVersion} is newer than this app (${DATABASE_VERSION})`);
  }

  const cache = requireCacheDir();
  const cipherPath = `${pathFromUri(cache)}mylife-restore-cipher.bin`;
  const plainPath = `${dbDirectory()}${RESTORE_NAME}`;
  await FileSystem.writeAsStringAsync(`file://${cipherPath}`, parsed.ciphertextBase64, {
    encoding: FileSystem.EncodingType.Base64
  });
  await FileSystem.deleteAsync(`file://${plainPath}`, { idempotent: true });

  const aadBase64 = encodeUtf8Base64(canonicalAad(manifest));
  const keyBase64 = await deriveKeyArgon2id(
    passphrase,
    manifest.kdf.saltBase64,
    manifest.kdf.opsLimit,
    manifest.kdf.memLimit
  );
  await decryptFileSecretstream(keyBase64, cipherPath, plainPath, aadBase64);

  const checked = await SQLite.openDatabaseAsync(RESTORE_NAME);
  const live = await SQLite.openDatabaseAsync(DB_NAME);
  const safety = await SQLite.openDatabaseAsync(SAFETY_NAME);
  try {
    const integrity = await checked.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (integrity?.integrity_check !== "ok") throw new Error("Restored database failed integrity_check");
    const foreignKeyViolations = await checked.getAllAsync<{ table: string; rowid: number | null; parent: string; fkid: number }>(
      "PRAGMA foreign_key_check"
    );
    if (foreignKeyViolations.length > 0) {
      throw new Error(`Restored database contains ${foreignKeyViolations.length} foreign-key violation(s)`);
    }
    const restoredVersion = await checked.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
    if (restoredVersion?.user_version !== manifest.schemaVersion) {
      throw new Error("Backup manifest schema version does not match the restored database");
    }

    // Create a SQLite-consistent safety copy. A raw file copy can omit committed
    // WAL contents, so use SQLite's online backup API for both directions.
    await SQLite.backupDatabaseAsync({
      sourceDatabase: live,
      sourceDatabaseName: "main",
      destDatabase: safety,
      destDatabaseName: "main"
    });
    const safetyIntegrity = await safety.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (safetyIntegrity?.integrity_check !== "ok") {
      throw new Error("Could not verify the pre-restore safety database; restore was not applied");
    }

    try {
      await SQLite.backupDatabaseAsync({
        sourceDatabase: checked,
        sourceDatabaseName: "main",
        destDatabase: live,
        destDatabaseName: "main"
      });
      const activatedIntegrity = await live.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
      const activatedForeignKeys = await live.getAllAsync<{ table: string; rowid: number | null; parent: string; fkid: number }>(
        "PRAGMA foreign_key_check"
      );
      if (activatedIntegrity?.integrity_check !== "ok" || activatedForeignKeys.length > 0) {
        throw new Error("Activated database failed post-restore validation");
      }
    } catch (activationError) {
      // Roll back through SQLite's backup API rather than deleting/replacing a
      // database file that may have an active WAL.
      await SQLite.backupDatabaseAsync({
        sourceDatabase: safety,
        sourceDatabaseName: "main",
        destDatabase: live,
        destDatabaseName: "main"
      });
      throw new Error(
        activationError instanceof Error
          ? `Restore activation failed; the previous database was restored: ${activationError.message}`
          : "Restore activation failed; the previous database was restored"
      );
    }
  } finally {
    await safety.closeAsync();
    await live.closeAsync();
    await checked.closeAsync();
  }
  return manifest;
}
