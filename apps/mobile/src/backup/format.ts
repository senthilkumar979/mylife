/** MyLife encrypted backup container format v1 (uncompressed payload inside Secretstream). */

export const BACKUP_MAGIC = "MYLIFEBAK";
export const BACKUP_FORMAT_VERSION = 1;
export const CHUNK_SIZE = 262_144;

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
    aadProfile: "manifest-canonical-v1";
  };
}

export function canonicalAad(manifest: BackupManifest): string {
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

export function validateManifest(value: unknown): BackupManifest {
  if (!value || typeof value !== "object") throw new Error("Backup manifest missing");
  const manifest = value as BackupManifest;
  if (manifest.formatVersion !== BACKUP_FORMAT_VERSION) throw new Error("Unsupported backup format version");
  if (manifest.crypto?.construction !== "crypto_secretstream_xchacha20poly1305") {
    throw new Error("Unsupported backup crypto construction");
  }
  if (manifest.kdf?.algorithm !== "argon2id" || manifest.kdf.keyBytes !== 32) {
    throw new Error("Unsupported backup key derivation");
  }
  if (!manifest.kdf.saltBase64 || !manifest.createdAt || !manifest.appVersion) {
    throw new Error("Backup manifest incomplete");
  }
  if (typeof manifest.schemaVersion !== "number") throw new Error("Backup schema version missing");
  return manifest;
}
