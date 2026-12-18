import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as SQLite from "expo-sqlite";
import {
  CHUNK_SIZE,
  MAX_BACKUP_ATTACHMENTS,
  MAX_BACKUP_ATTACHMENT_BYTES,
  MAX_BACKUP_TOTAL_ATTACHMENT_BYTES,
  BACKUP_FORMAT_VERSION,
  BACKUP_MAGIC,
  canonicalAad,
  canonicalLegacyAad,
  createEnvelopeHeader,
  decodeUtf8Base64,
  encodeUtf8Base64,
  localDateKeyFromDate,
  resolveTimeZone,
  validateEnvelopeHeader,
  validateManifest,
  type BackupManifest
} from "./format";
import { tryWithBackupLock } from "./backupLock";
import { syncTodayWidget } from "../widgets/syncTodayWidget";
import {
  deriveKeyArgon2id,
  encryptFileSecretstream,
  decryptFileSecretstream,
  generateSaltBase64,
  extractBackupPayload,
  sha256File,
  packBackupPayloadV3,
  extractBackupPayloadV3,
  packBackupContainer,
  unpackBackupContainer,
  MEMLIMIT_INTERACTIVE,
  OPSLIMIT_INTERACTIVE
} from "../../modules/mylife-sodium/src";
import { DATABASE_VERSION } from "../database/migrations";
import { getBookCoverUri } from "../attachments/bookCovers";
import { activateVerifiedRestore } from "./restoreActivation";

const DB_NAME = "mylife.db";
const SNAPSHOT_NAME = "mylife-backup-snapshot.db";
const RESTORE_NAME = "mylife-restore-verified.db";
const VERIFY_NAME = "mylife-backup-verified.db";
const RESTORE_ATTACHMENTS_NAME = "mylife-restore-attachments";

export { activateVerifiedRestore };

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


type AttachmentSource = { path: string; absolutePath: string };

async function collectReferencedAttachments(databaseName: string): Promise<AttachmentSource[]> {
  const db = await SQLite.openDatabaseAsync(databaseName);
  try {
    const rows = await db.getAllAsync<{ cover_path: string }>(
      "SELECT DISTINCT cover_path FROM books WHERE cover_path IS NOT NULL AND trim(cover_path) <> '' ORDER BY cover_path"
    );
    if (rows.length > MAX_BACKUP_ATTACHMENTS) throw new Error("Too many referenced book covers for one backup");
    const attachments: AttachmentSource[] = [];
    let totalBytes = 0;
    for (const row of rows) {
      const uri = getBookCoverUri(row.cover_path);
      if (!uri) throw new Error(`Book cover path is invalid: ${row.cover_path}`);
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists || !("size" in info) || typeof info.size !== "number" || info.size <= 0) {
        throw new Error(`A referenced book cover is missing: ${row.cover_path}`);
      }
      if (info.size > MAX_BACKUP_ATTACHMENT_BYTES) {
        throw new Error(`Book cover exceeds the ${MAX_BACKUP_ATTACHMENT_BYTES / (1024 * 1024)} MiB backup limit: ${row.cover_path}`);
      }
      totalBytes += info.size;
      if (totalBytes > MAX_BACKUP_TOTAL_ATTACHMENT_BYTES) {
        throw new Error("Referenced book covers exceed the total backup attachment limit");
      }
      attachments.push({ path: row.cover_path, absolutePath: pathFromUri(uri) });
    }
    return attachments;
  } finally {
    await db.closeAsync();
  }
}

async function assertAttachmentReferences(
  db: SQLite.SQLiteDatabase,
  attachments: BackupManifest["attachments"]
): Promise<void> {
  const rows = await db.getAllAsync<{ cover_path: string }>(
    "SELECT DISTINCT cover_path FROM books WHERE cover_path IS NOT NULL AND trim(cover_path) <> '' ORDER BY cover_path"
  );
  const actual = rows.map(row => row.cover_path);
  const expected = (attachments ?? []).map(item => item.path).sort();
  if (actual.length !== expected.length || actual.some((path, index) => path !== expected[index])) {
    throw new Error("Backup attachment list does not match the database references");
  }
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

/** Core create path; caller must hold the shared backup lock. */
export async function createEncryptedBackupUnlocked(
  passphrase: string,
  appVersion: string
): Promise<{ uri: string; manifest: BackupManifest }> {
  if (!passphrase.trim()) throw new Error("Passphrase is required");
  const cache = requireCacheDir();
  const cachePath = pathFromUri(cache);
  const snapshotPath = await createWalSnapshot();
  const payloadPath = `${cachePath}mylife-backup-plaintext-payload.tmp`;
  const encryptedPath = `${cachePath}mylife-backup-encrypted-payload.tmp`;
  const verifyEncryptedPath = `${cachePath}mylife-backup-verify-encrypted.tmp`;
  const verifyPayloadPath = `${cachePath}mylife-backup-verify-plaintext.tmp`;
  const verifyDbPath = `${dbDirectory()}${VERIFY_NAME}`;
  const verifyAttachmentsPath = `${cachePath}mylife-backup-verify-attachments`;
  const createdDate = new Date();
  const createdAt = createdDate.toISOString();
  const outputPath = `${cachePath}mylife-backup-${createdAt.replace(/[:.]/g, "-")}.mylife`;
  let archiveVerified = false;

  try {
    const referencedAttachments = await collectReferencedAttachments(SNAPSHOT_NAME);
    const databaseIntegrity = await sha256File(snapshotPath);
    const attachmentMetadata = [];
    for (const attachment of referencedAttachments) {
      const integrity = await sha256File(attachment.absolutePath);
      attachmentMetadata.push({ path: attachment.path, ...integrity });
    }

    const saltBase64 = await generateSaltBase64();
    const manifest: BackupManifest = {
      formatVersion: BACKUP_FORMAT_VERSION,
      createdAt,
      createdLocalDate: localDateKeyFromDate(createdDate),
      createdTimeZone: resolveTimeZone(),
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
      },
      database: databaseIntegrity,
      attachments: attachmentMetadata
    };
    validateManifest(manifest);

    const header = createEnvelopeHeader(manifest);
    const headerJson = JSON.stringify(header);
    const aadBase64 = encodeUtf8Base64(canonicalAad(header));
    const keyBase64 = await deriveKeyArgon2id(passphrase, saltBase64, OPSLIMIT_INTERACTIVE, MEMLIMIT_INTERACTIVE);

    await packBackupPayloadV3(
      encodeUtf8Base64(JSON.stringify(manifest)),
      snapshotPath,
      JSON.stringify(referencedAttachments),
      payloadPath
    );
    await encryptFileSecretstream(keyBase64, payloadPath, encryptedPath, aadBase64, CHUNK_SIZE);
    await packBackupContainer(encodeUtf8Base64(headerJson), encryptedPath, outputPath);

    // Authenticate the actual on-disk archive, then verify every extracted file.
    const verifyHeader = await unpackBackupContainer(outputPath, verifyEncryptedPath);
    if (verifyHeader !== encodeUtf8Base64(headerJson)) throw new Error("Backup container header verification failed");
    await decryptFileSecretstream(keyBase64, verifyEncryptedPath, verifyPayloadPath, aadBase64);
    const verifyManifestBase64 = await extractBackupPayloadV3(verifyPayloadPath, verifyDbPath, verifyAttachmentsPath);
    const verifyManifest = validateManifest(JSON.parse(decodeUtf8Base64(verifyManifestBase64)));
    if (JSON.stringify(verifyManifest) !== JSON.stringify(manifest)) throw new Error("Backup manifest verification failed");

    const verifyDb = await SQLite.openDatabaseAsync(VERIFY_NAME);
    try {
      const integrity = await verifyDb.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
      const version = await verifyDb.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
      if (integrity?.integrity_check !== "ok" || version?.user_version !== manifest.schemaVersion) {
        throw new Error("Completed backup failed database verification");
      }
      await assertAttachmentReferences(verifyDb, manifest.attachments);
    } finally {
      await verifyDb.closeAsync();
    }
    for (const attachment of manifest.attachments ?? []) {
      const extracted = `${verifyAttachmentsPath}/${attachment.path}`;
      const info = await FileSystem.getInfoAsync(`file://${extracted}`);
      if (!info.exists || !("size" in info) || info.size !== attachment.sizeBytes) {
        throw new Error(`Completed backup is missing attachment: ${attachment.path}`);
      }
    }
    archiveVerified = true;
    return { uri: `file://${outputPath}`, manifest };
  } finally {
    if (!archiveVerified) await removeFile(outputPath);
    await removeFile(snapshotPath);
    await removeFile(payloadPath);
    await removeFile(encryptedPath);
    await removeFile(verifyEncryptedPath);
    await removeFile(verifyPayloadPath);
    await removeFile(verifyDbPath);
    await FileSystem.deleteAsync(`file://${verifyAttachmentsPath}`, { idempotent: true });
  }
}

export async function createEncryptedBackup(
  passphrase: string,
  appVersion: string
): Promise<{ uri: string; manifest: BackupManifest }> {
  return tryWithBackupLock(() => createEncryptedBackupUnlocked(passphrase, appVersion));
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

async function restoreEncryptedBackupUnlocked(fileUri: string, passphrase: string): Promise<BackupManifest> {
  if (!passphrase.trim()) throw new Error("Passphrase is required");
  if (fileUri.toLowerCase().endsWith(".json")) return restoreLegacyJsonBackup(fileUri, passphrase);

  const cachePath = pathFromUri(requireCacheDir());
  const encryptedPath = `${cachePath}mylife-restore-encrypted-payload.tmp`;
  const payloadPath = `${cachePath}mylife-restore-plaintext-payload.tmp`;
  const plainPath = `${dbDirectory()}${RESTORE_NAME}`;
  const documentDirectory = FileSystem.documentDirectory;
  if (!documentDirectory) throw new Error("Persistent attachment storage is unavailable");
  // Extraction is temporary work: keep it in Caches, not Documents. The native
  // extractor replaces this directory before writing, and activation moves only
  // the verified book-covers directory into persistent Documents storage.
  const attachmentsStagingDirectory = `${cachePath}${RESTORE_ATTACHMENTS_NAME}`;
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

    if (header.formatVersion === 2) {
      const legacyManifestBase64 = await extractBackupPayload(payloadPath, plainPath);
      const legacyManifest = validateManifest(JSON.parse(decodeUtf8Base64(legacyManifestBase64)));
      if (legacyManifest.formatVersion !== 2) throw new Error("Backup manifest/container version mismatch");
      if (JSON.stringify(legacyManifest.kdf) !== JSON.stringify(header.kdf) ||
          JSON.stringify(legacyManifest.crypto) !== JSON.stringify(header.crypto)) {
        throw new Error("Backup manifest does not match the authenticated envelope header");
      }
      await activateVerifiedRestore(plainPath, legacyManifest);
      return legacyManifest;
    }

    const manifestBase64 = await extractBackupPayloadV3(payloadPath, plainPath, pathFromUri(attachmentsStagingDirectory));
    const manifest = validateManifest(JSON.parse(decodeUtf8Base64(manifestBase64)));
    if (manifest.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("Backup manifest/container version mismatch");
    if (JSON.stringify(manifest.kdf) !== JSON.stringify(header.kdf) ||
        JSON.stringify(manifest.crypto) !== JSON.stringify(header.crypto)) {
      throw new Error("Backup manifest does not match the authenticated envelope header");
    }
    await activateVerifiedRestore(plainPath, manifest, attachmentsStagingDirectory);
    return manifest;
  } finally {
    await removeFile(encryptedPath);
    await removeFile(payloadPath);
    await removeFile(plainPath);
    try {
      await FileSystem.deleteAsync(`file://${attachmentsStagingDirectory}`, { idempotent: true });
    } catch (cleanupError) {
      // Cleanup must not turn a verified, activated restore into a reported failure.
      // A subsequent native extraction replaces this cache-only staging directory.
      console.warn("MyLife restore staging cleanup failed; temporary files may remain until the next restore.", cleanupError);
    }
  }
}

async function syncWidgetsAfterRestore(): Promise<void> {
  const live = await SQLite.openDatabaseAsync(DB_NAME);
  try {
    await syncTodayWidget(live);
  } catch (error) {
    console.warn("[MyLife] Post-restore widget sync failed:", error);
  } finally {
    await live.closeAsync().catch(() => undefined);
  }
}

export async function restoreEncryptedBackup(fileUri: string, passphrase: string): Promise<BackupManifest> {
  return tryWithBackupLock(async () => {
    const manifest = await restoreEncryptedBackupUnlocked(fileUri, passphrase);
    await syncWidgetsAfterRestore();
    return manifest;
  });
}
