import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as SQLite from "expo-sqlite";
import {
  CHUNK_SIZE,
  BACKUP_FORMAT_VERSION,
  BACKUP_MAGIC,
  canonicalAad,
  canonicalLegacyAad,
  createEnvelopeHeader,
  decodeUtf8Base64,
  encodeBackupPayloadPrefix,
  encodeUtf8Base64,
  validateEnvelopeHeader,
  validateManifest,
  type BackupManifest
} from "./format";
import {
  deriveKeyArgon2id,
  encryptFileSecretstream,
  decryptFileSecretstream,
  generateSaltBase64,
  prependBytesToFile,
  extractBackupPayload,
  packBackupContainer,
  unpackBackupContainer,
  MEMLIMIT_INTERACTIVE,
  OPSLIMIT_INTERACTIVE
} from "../../modules/mylife-sodium/src";
import { DATABASE_VERSION } from "../database/migrations";

const DB_NAME = "mylife.db";
const SNAPSHOT_NAME = "mylife-backup-snapshot.db";
const RESTORE_NAME = "mylife-restore-verified.db";
const SAFETY_NAME = "mylife-pre-restore-safety.db";
const VERIFY_NAME = "mylife-backup-verified.db";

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

async function removeFile(path: string): Promise<void> {
  await FileSystem.deleteAsync(`file://${path}`, { idempotent: true });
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
      aadProfile: "envelope-header-v1"
    }
  };

  const cachePath = pathFromUri(cache);
  const payloadPath = `${cachePath}mylife-backup-plaintext-payload.tmp`;
  const encryptedPath = `${cachePath}mylife-backup-encrypted-payload.tmp`;
  const outputPath = `${cachePath}mylife-backup-${manifest.createdAt.replace(/[:.]/g, "-")}.mylife`;
  const header = createEnvelopeHeader(manifest);
  const headerJson = JSON.stringify(header);
  const aadBase64 = encodeUtf8Base64(canonicalAad(header));
  const keyBase64 = await deriveKeyArgon2id(passphrase, saltBase64, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);

  try {
    // The manifest is inside the authenticated encrypted stream. Native file
    // operations prepend/copy bounded chunks; JS never reads the database bytes.
    await prependBytesToFile(encodeBackupPayloadPrefix(manifest), snapshotPath, payloadPath);
    await encryptFileSecretstream(keyBase64, payloadPath, encryptedPath, aadBase64, CHUNK_SIZE);
    await packBackupContainer(encodeUtf8Base64(headerJson), encryptedPath, outputPath);

    // Re-open the completed archive and authenticate/decrypt it before reporting
    // success. This verifies the actual container on disk, not just temp output.
    const verifyEncryptedPath = `${cachePath}mylife-backup-verify-encrypted.tmp`;
    const verifyPayloadPath = `${cachePath}mylife-backup-verify-plaintext.tmp`;
    const verifyDbPath = `${dbDirectory()}${VERIFY_NAME}`;
    try {
      const verifyHeader = await unpackBackupContainer(outputPath, verifyEncryptedPath);
      if (verifyHeader !== encodeUtf8Base64(headerJson)) throw new Error("Backup container header verification failed");
      await decryptFileSecretstream(keyBase64, verifyEncryptedPath, verifyPayloadPath, aadBase64);
      const verifyManifestBase64 = await extractBackupPayload(verifyPayloadPath, verifyDbPath);
      const verifyManifest = validateManifest(JSON.parse(decodeUtf8Base64(verifyManifestBase64)));
      if (JSON.stringify(verifyManifest) !== JSON.stringify(manifest)) throw new Error("Backup manifest verification failed");
      const verifyDb = await SQLite.openDatabaseAsync(VERIFY_NAME);
      try {
        const integrity = await verifyDb.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
        const version = await verifyDb.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
        if (integrity?.integrity_check !== "ok" || version?.user_version !== manifest.schemaVersion) {
          throw new Error("Completed backup failed database verification");
        }
      } finally {
        await verifyDb.closeAsync();
      }
    } finally {
      await removeFile(verifyEncryptedPath);
      await removeFile(verifyPayloadPath);
      await removeFile(verifyDbPath);
    }
    return { uri: `file://${outputPath}`, manifest };
  } finally {
    await removeFile(payloadPath);
    await removeFile(encryptedPath);
  }
}

export async function shareBackup(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is unavailable on this device");
  await Sharing.shareAsync(uri, {
    mimeType: "application/octet-stream",
    dialogTitle: "Export MyLife encrypted backup",
    UTI: "public.data"
  });
}

export async function pickBackupFile(): Promise<string> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["public.data", "application/octet-stream", "application/json", "*/*"],
    copyToCacheDirectory: true,
    multiple: false
  });
  if (result.canceled || !result.assets?.[0]?.uri) throw new Error("No backup file selected");
  return result.assets[0].uri;
}

async function activateVerifiedRestore(plainPath: string, manifest: BackupManifest): Promise<void> {
  if (manifest.schemaVersion > DATABASE_VERSION) {
    throw new Error(`Backup schema ${manifest.schemaVersion} is newer than this app (${DATABASE_VERSION})`);
  }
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
  void plainPath;
}

async function restoreLegacyJsonBackup(fileUri: string, passphrase: string): Promise<BackupManifest> {
  // Compatibility path for v1 JSON backups only. New v2 archives never use
  // whole-file JSON/base64 reads.
  const raw = await FileSystem.readAsStringAsync(fileUri, { encoding: FileSystem.EncodingType.UTF8 });
  let parsed: { magic?: string; manifest?: unknown; ciphertextBase64?: string };
  try {
    parsed = JSON.parse(raw) as { magic?: string; manifest?: unknown; ciphertextBase64?: string };
  } catch {
    throw new Error("Backup file is not a supported MyLife backup");
  }
  if (parsed.magic !== BACKUP_MAGIC || !parsed.ciphertextBase64) throw new Error("Not a supported MyLife backup file");
  const manifest = validateManifest(parsed.manifest);
  if (manifest.formatVersion !== 1) throw new Error("Unsupported legacy backup version");
  const cachePath = pathFromUri(requireCacheDir());
  const cipherPath = `${cachePath}mylife-legacy-restore-cipher.tmp`;
  const plainPath = `${dbDirectory()}${RESTORE_NAME}`;
  await FileSystem.writeAsStringAsync(`file://${cipherPath}`, parsed.ciphertextBase64, { encoding: FileSystem.EncodingType.Base64 });
  await removeFile(plainPath);
  const aadBase64 = encodeUtf8Base64(canonicalLegacyAad(manifest));
  const keyBase64 = await deriveKeyArgon2id(passphrase, manifest.kdf.saltBase64, manifest.kdf.opsLimit, manifest.kdf.memLimit);
  try {
    await decryptFileSecretstream(keyBase64, cipherPath, plainPath, aadBase64);
    await activateVerifiedRestore(plainPath, manifest);
    return manifest;
  } finally {
    await removeFile(cipherPath);
    await removeFile(plainPath);
  }
}

export async function restoreEncryptedBackup(fileUri: string, passphrase: string): Promise<BackupManifest> {
  if (!passphrase.trim()) throw new Error("Passphrase is required");
  if (fileUri.toLowerCase().endsWith(".json")) return restoreLegacyJsonBackup(fileUri, passphrase);

  const cachePath = pathFromUri(requireCacheDir());
  const encryptedPath = `${cachePath}mylife-restore-encrypted-payload.tmp`;
  const payloadPath = `${cachePath}mylife-restore-plaintext-payload.tmp`;
  const plainPath = `${dbDirectory()}${RESTORE_NAME}`;
  await removeFile(encryptedPath);
  await removeFile(payloadPath);
  await removeFile(plainPath);

  try {
    const headerBase64 = await unpackBackupContainer(pathFromUri(fileUri), encryptedPath);
    const headerValue: unknown = JSON.parse(decodeUtf8Base64(headerBase64));
    const header = validateEnvelopeHeader(headerValue);
    const aadBase64 = encodeUtf8Base64(canonicalAad(header));
    const keyBase64 = await deriveKeyArgon2id(
      passphrase,
      header.kdf.saltBase64,
      header.kdf.opsLimit,
      header.kdf.memLimit
    );
    await decryptFileSecretstream(keyBase64, encryptedPath, payloadPath, aadBase64);
    const manifestBase64 = await extractBackupPayload(payloadPath, plainPath);
    const manifest = validateManifest(JSON.parse(decodeUtf8Base64(manifestBase64)));
    if (manifest.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("Backup manifest/container version mismatch");
    if (JSON.stringify(manifest.kdf) !== JSON.stringify(header.kdf) ||
        JSON.stringify(manifest.crypto) !== JSON.stringify(header.crypto)) {
      throw new Error("Backup manifest does not match the authenticated envelope header");
    }
    await activateVerifiedRestore(plainPath, manifest);
    return manifest;
  } finally {
    await removeFile(encryptedPath);
    await removeFile(payloadPath);
    await removeFile(plainPath);
  }
}
