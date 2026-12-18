/** MyLife encrypted backup container format v1 (uncompressed payload inside Secretstream). */

export const BACKUP_MAGIC = "MYLIFEBAK";
export const BACKUP_FORMAT_VERSION = 2;
export const CHUNK_SIZE = 262_144;

// Bounds are deliberately tighter than libsodium's theoretical limits. They are
// part of format v1's input-validation policy and must be reviewed before change.
export const MIN_ARGON2_OPS_LIMIT = 1;
export const MAX_ARGON2_OPS_LIMIT = 4;
export const MIN_ARGON2_MEM_LIMIT = 8 * 1024 * 1024;
export const MAX_ARGON2_MEM_LIMIT = 128 * 1024 * 1024;
const SODIUM_SALT_BYTES = 16;
const MAX_APP_VERSION_LENGTH = 64;

export interface BackupManifest {
  formatVersion: number;
  createdAt: string;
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
}

export interface BackupEnvelopeHeader {\n  magic: typeof BACKUP_MAGIC;\n  formatVersion: number;\n  kdf: BackupManifest["kdf"];\n  crypto: BackupManifest["crypto"];\n}\n\nexport function createEnvelopeHeader(manifest: BackupManifest): BackupEnvelopeHeader {\n  return { magic: BACKUP_MAGIC, formatVersion: manifest.formatVersion, kdf: manifest.kdf, crypto: manifest.crypto };\n}\n\nexport function validateEnvelopeHeader(value: unknown): BackupEnvelopeHeader {\n  if (!isRecord(value) || !hasOnlyKeys(value, ["magic", "formatVersion", "kdf", "crypto"])) throw new Error("Backup envelope header is invalid");\n  if (value.magic !== BACKUP_MAGIC || value.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("Unsupported backup container");\n  const manifestLike = { formatVersion: BACKUP_FORMAT_VERSION, createdAt: new Date(0).toISOString(), appVersion: "0", schemaVersion: 1, databaseFileName: "mylife.db", payloadEncoding: "raw-sqlite", compression: "none", kdf: value.kdf, crypto: value.crypto };\n  validateManifest(manifestLike);\n  return value as unknown as BackupEnvelopeHeader;\n}\n\nexport function canonicalAad(header: BackupEnvelopeHeader): string {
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
\nexport function encodeUtf8Base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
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

function decodedBase64Length(value: string): number | null {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  try {
    return atob(value).length;
  } catch {
    return null;
  }
}

export function validateManifest(value: unknown): BackupManifest {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    "formatVersion", "createdAt", "appVersion", "schemaVersion",
    "databaseFileName", "payloadEncoding", "compression", "kdf", "crypto"
  ])) throw new Error("Backup manifest missing or contains unsupported fields");
  const manifest = value as unknown as BackupManifest;
  if (manifest.formatVersion !== 1 && manifest.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("Unsupported backup format version");
  if (typeof manifest.createdAt !== "string" || !Number.isFinite(Date.parse(manifest.createdAt))) {
    throw new Error("Backup creation date is invalid");
  }
  if (
    typeof manifest.appVersion !== "string" ||
    manifest.appVersion.length === 0 ||
    manifest.appVersion.length > MAX_APP_VERSION_LENGTH
  ) {
    throw new Error("Backup app version is invalid");
  }
  if (!Number.isSafeInteger(manifest.schemaVersion) || manifest.schemaVersion < 1) {
    throw new Error("Backup schema version is invalid");
  }
  if (manifest.databaseFileName !== "mylife.db") throw new Error("Unsupported backup database file");
  if (manifest.payloadEncoding !== "raw-sqlite" || manifest.compression !== "none") {
    throw new Error("Unsupported backup payload encoding");
  }
  if (
    !isRecord(value.kdf) ||
    !hasOnlyKeys(value.kdf, ["algorithm", "saltBase64", "opsLimit", "memLimit", "keyBytes"]) ||
    value.kdf.algorithm !== "argon2id" ||
    value.kdf.keyBytes !== 32
  ) {
    throw new Error("Unsupported backup key derivation");
  }
  const kdf = value.kdf;
  if (
    !Number.isSafeInteger(kdf.opsLimit) ||
    (kdf.opsLimit as number) < MIN_ARGON2_OPS_LIMIT ||
    (kdf.opsLimit as number) > MAX_ARGON2_OPS_LIMIT ||
    !Number.isSafeInteger(kdf.memLimit) ||
    (kdf.memLimit as number) < MIN_ARGON2_MEM_LIMIT ||
    (kdf.memLimit as number) > MAX_ARGON2_MEM_LIMIT
  ) {
    throw new Error("Backup key derivation parameters are outside the supported safety limits");
  }
  if (typeof kdf.saltBase64 !== "string" || decodedBase64Length(kdf.saltBase64) !== SODIUM_SALT_BYTES) {
    throw new Error("Backup salt is invalid");
  }
  if (
    !isRecord(value.crypto) ||
    !hasOnlyKeys(value.crypto, ["construction", "aadProfile"]) ||
    value.crypto.construction !== "crypto_secretstream_xchacha20poly1305" ||
    value.crypto.aadProfile !== "manifest-canonical-v1"
  ) {
    throw new Error("Unsupported backup crypto construction");
  }
  return manifest;
}
