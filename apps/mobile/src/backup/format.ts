/** Versioned encrypted backup container metadata and validation. */

export const BACKUP_MAGIC = "MYLIFEBAK";
export const BACKUP_FORMAT_VERSION = 3;
export const CHUNK_SIZE = 262_144;
export const MAX_BACKUP_ATTACHMENTS = 1_000;
export const MAX_BACKUP_ATTACHMENT_BYTES = 12 * 1024 * 1024;
export const MAX_BACKUP_TOTAL_ATTACHMENT_BYTES = 512 * 1024 * 1024;

export const MIN_ARGON2_OPS_LIMIT = 1;
export const MAX_ARGON2_OPS_LIMIT = 4;
export const MIN_ARGON2_MEM_LIMIT = 8 * 1024 * 1024;
export const MAX_ARGON2_MEM_LIMIT = 128 * 1024 * 1024;
const SODIUM_SALT_BYTES = 16;
const MAX_APP_VERSION_LENGTH = 64;

export interface BackupFileIntegrity {
  sizeBytes: number;
  sha256: string;
}

export interface BackupAttachment extends BackupFileIntegrity {
  path: string;
}

export interface BackupManifest {
  formatVersion: number;
  createdAt: string;
  /** Local calendar date (YYYY-MM-DD) used for daily retention; optional on older archives. */
  createdLocalDate?: string;
  /** IANA timezone when available; optional on older archives. */
  createdTimeZone?: string;
  appVersion: string;
  schemaVersion: number;
  databaseFileName: string;
  payloadEncoding: "raw-sqlite";
  compression: "none";
  kdf: {
    algorithm: "argon2id";
    saltBase64: string;
    opsLimit: number;
    memLimit: number;
    keyBytes: 32;
  };
  crypto: {
    construction: "crypto_secretstream_xchacha20poly1305";
    aadProfile: "envelope-header-v1" | "manifest-canonical-v1";
  };
  database?: BackupFileIntegrity;
  attachments?: BackupAttachment[];
}

export interface BackupEnvelopeHeader {
  magic: typeof BACKUP_MAGIC;
  formatVersion: number;
  kdf: BackupManifest["kdf"];
  crypto: BackupManifest["crypto"];
}

export function createEnvelopeHeader(manifest: BackupManifest): BackupEnvelopeHeader {
  return { magic: BACKUP_MAGIC, formatVersion: manifest.formatVersion, kdf: manifest.kdf, crypto: manifest.crypto };
}

export function canonicalAad(header: BackupEnvelopeHeader): string {
  return JSON.stringify({
    magic: header.magic,
    formatVersion: header.formatVersion,
    kdf: header.kdf,
    crypto: header.crypto
  });
}

export function canonicalLegacyAad(manifest: BackupManifest): string {
  return JSON.stringify({
    formatVersion: manifest.formatVersion,
    createdAt: manifest.createdAt,
    appVersion: manifest.appVersion,
    schemaVersion: manifest.schemaVersion,
    databaseFileName: manifest.databaseFileName,
    payloadEncoding: manifest.payloadEncoding,
    compression: manifest.compression,
    kdf: manifest.kdf,
    crypto: manifest.crypto
  });
}

export function encodeUtf8Base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

export function decodeUtf8Base64(value: string): string {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, expected: string[]): boolean {
  const actual = Object.keys(value).sort();
  const allowed = [...expected].sort();
  return actual.length === allowed.length && actual.every((key, index) => key === allowed[index]);
}

function hasRequiredAndOptionalKeys(
  value: Record<string, unknown>,
  required: string[],
  optional: string[] = []
): boolean {
  for (const key of required) {
    if (!(key in value)) return false;
  }
  const allowed = new Set([...required, ...optional]);
  return Object.keys(value).every(key => allowed.has(key));
}

export function localDateKeyFromDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function resolveTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Keep newest file per local_date, then drop dates beyond retentionCount. */
export function selectExpiredBackupIds(
  rows: { id: string; local_date: string; created_at: string }[],
  retentionCount: number
): string[] {
  const byDate = new Map<string, { id: string; created_at: string }>();
  for (const row of rows) {
    const existing = byDate.get(row.local_date);
    if (!existing || row.created_at > existing.created_at) byDate.set(row.local_date, row);
  }
  const retainedIds = new Set(
    [...byDate.entries()]
      .sort((a, b) => b[1].created_at.localeCompare(a[1].created_at))
      .slice(0, Math.max(0, retentionCount))
      .map(([, row]) => row.id)
  );
  return rows.filter(row => !retainedIds.has(row.id)).map(row => row.id);
}

function decodedBase64Length(value: string): number | null {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  try { return atob(value).length; } catch { return null; }
}

function validateIntegrity(value: unknown, label: string, maxBytes: number): BackupFileIntegrity {
  if (!isRecord(value) || !hasOnlyKeys(value, ["sizeBytes", "sha256"]) ||
      !Number.isSafeInteger(value.sizeBytes) || (value.sizeBytes as number) < 0 ||
      (value.sizeBytes as number) > maxBytes ||
      typeof value.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value.sha256)) {
    throw new Error(`${label} integrity metadata is invalid`);
  }
  return value as unknown as BackupFileIntegrity;
}

function isValidAttachmentPath(path: string): boolean {
  if (!path.startsWith("book-covers/") || path.startsWith("/") || path.includes("\\") ||
      path.split("/").some(part => !part || part === "." || part === "..")) return false;
  return /^book-covers\/[a-f0-9]{32}\/cover-[0-9]+-[0-9]+\.(?:jpg|png|webp|heic)$/i.test(path);
}

export function encodeBackupPayloadPrefix(manifest: BackupManifest): string {
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  if (json.length === 0 || json.length > 64 * 1024) throw new Error("Backup manifest is too large");
  const prefix = new Uint8Array(4 + json.length);
  const length = json.length;
  prefix[0] = (length >>> 24) & 255;
  prefix[1] = (length >>> 16) & 255;
  prefix[2] = (length >>> 8) & 255;
  prefix[3] = length & 255;
  prefix.set(json, 4);
  let binary = "";
  prefix.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

export function validateManifest(value: unknown): BackupManifest {
  if (!isRecord(value)) throw new Error("Backup manifest missing or invalid");
  const version = value.formatVersion;
  const legacyKeys = [
    "formatVersion", "createdAt", "appVersion", "schemaVersion", "databaseFileName",
    "payloadEncoding", "compression", "kdf", "crypto"
  ];
  const optionalLocalKeys = ["createdLocalDate", "createdTimeZone"];
  const v3Keys = [...legacyKeys, "database", "attachments"];
  if (version === 1 || version === 2) {
    if (!hasRequiredAndOptionalKeys(value, legacyKeys, optionalLocalKeys)) {
      throw new Error("Backup manifest contains unsupported fields or version");
    }
  } else if (version === BACKUP_FORMAT_VERSION) {
    if (!hasRequiredAndOptionalKeys(value, v3Keys, optionalLocalKeys)) {
      throw new Error("Backup manifest contains unsupported fields or version");
    }
  } else {
    throw new Error("Backup manifest contains unsupported fields or version");
  }
  const manifest = value as unknown as BackupManifest;
  if (typeof manifest.createdAt !== "string" || !Number.isFinite(Date.parse(manifest.createdAt))) {
    throw new Error("Backup creation date is invalid");
  }
  if (manifest.createdLocalDate !== undefined) {
    if (typeof manifest.createdLocalDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(manifest.createdLocalDate)) {
      throw new Error("Backup local date is invalid");
    }
  }
  if (manifest.createdTimeZone !== undefined) {
    if (typeof manifest.createdTimeZone !== "string" || manifest.createdTimeZone.length === 0 ||
        manifest.createdTimeZone.length > 64) {
      throw new Error("Backup time zone is invalid");
    }
  }
  if (typeof manifest.appVersion !== "string" || manifest.appVersion.length === 0 ||
      manifest.appVersion.length > MAX_APP_VERSION_LENGTH) throw new Error("Backup app version is invalid");
  if (!Number.isSafeInteger(manifest.schemaVersion) || manifest.schemaVersion < 1) {
    throw new Error("Backup schema version is invalid");
  }
  if (manifest.databaseFileName !== "mylife.db") throw new Error("Unsupported backup database file");
  if (manifest.payloadEncoding !== "raw-sqlite" || manifest.compression !== "none") {
    throw new Error("Unsupported backup payload encoding");
  }
  if (!isRecord(value.kdf) || !hasOnlyKeys(value.kdf, ["algorithm", "saltBase64", "opsLimit", "memLimit", "keyBytes"]) ||
      value.kdf.algorithm !== "argon2id" || value.kdf.keyBytes !== 32) {
    throw new Error("Unsupported backup key derivation");
  }
  const kdf = value.kdf;
  if (!Number.isSafeInteger(kdf.opsLimit) || (kdf.opsLimit as number) < MIN_ARGON2_OPS_LIMIT ||
      (kdf.opsLimit as number) > MAX_ARGON2_OPS_LIMIT || !Number.isSafeInteger(kdf.memLimit) ||
      (kdf.memLimit as number) < MIN_ARGON2_MEM_LIMIT || (kdf.memLimit as number) > MAX_ARGON2_MEM_LIMIT) {
    throw new Error("Backup key derivation parameters are outside the supported safety limits");
  }
  if (typeof kdf.saltBase64 !== "string" || decodedBase64Length(kdf.saltBase64) !== SODIUM_SALT_BYTES) {
    throw new Error("Backup salt is invalid");
  }
  const expectedAad = version === 1 ? "manifest-canonical-v1" : "envelope-header-v1";
  if (!isRecord(value.crypto) || !hasOnlyKeys(value.crypto, ["construction", "aadProfile"]) ||
      value.crypto.construction !== "crypto_secretstream_xchacha20poly1305" ||
      value.crypto.aadProfile !== expectedAad) {
    throw new Error("Unsupported backup crypto construction");
  }
  if (version === BACKUP_FORMAT_VERSION) {
    const databaseIntegrity = validateIntegrity(value.database, "Database", Number.MAX_SAFE_INTEGER);
    if (databaseIntegrity.sizeBytes <= 0) throw new Error("Backup database is empty");
    if (!Array.isArray(value.attachments) || value.attachments.length > MAX_BACKUP_ATTACHMENTS) {
      throw new Error("Backup attachment list is invalid");
    }
    const seen = new Set<string>();
    let totalBytes = 0;
    for (const item of value.attachments) {
      if (!isRecord(item) || !hasOnlyKeys(item, ["path", "sizeBytes", "sha256"]) ||
          typeof item.path !== "string" || !isValidAttachmentPath(item.path) || seen.has(item.path)) {
        throw new Error("Backup attachment path is invalid or duplicated");
      }
      const integrity = validateIntegrity({ sizeBytes: item.sizeBytes, sha256: item.sha256 }, "Attachment", MAX_BACKUP_ATTACHMENT_BYTES);
      if (integrity.sizeBytes <= 0) throw new Error("Backup attachment is empty");
      seen.add(item.path);
      totalBytes += integrity.sizeBytes;
      if (totalBytes > MAX_BACKUP_TOTAL_ATTACHMENT_BYTES) throw new Error("Backup attachments exceed the total size limit");
    }
  }
  return manifest;
}

export function validateEnvelopeHeader(value: unknown): BackupEnvelopeHeader {
  if (!isRecord(value) || !hasOnlyKeys(value, ["magic", "formatVersion", "kdf", "crypto"])) {
    throw new Error("Backup envelope header is invalid");
  }
  if (value.magic !== BACKUP_MAGIC || (value.formatVersion !== 2 && value.formatVersion !== BACKUP_FORMAT_VERSION)) {
    throw new Error("Unsupported backup container");
  }
  const manifestLike = {
    formatVersion: value.formatVersion,
    createdAt: new Date(0).toISOString(),
    appVersion: "0",
    schemaVersion: 1,
    databaseFileName: "mylife.db",
    payloadEncoding: "raw-sqlite",
    compression: "none",
    kdf: value.kdf,
    crypto: value.crypto,
    ...(value.formatVersion === BACKUP_FORMAT_VERSION
      ? { database: { sizeBytes: 0, sha256: "0".repeat(64) }, attachments: [] }
      : {})
  };
  validateManifest(manifestLike);
  return value as unknown as BackupEnvelopeHeader;
}
