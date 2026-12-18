import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT_VERSION,
  selectExpiredBackupIds,
  validateManifest
} from "./format";

const VALID_SALT = Buffer.alloc(16, 7).toString("base64");
const VALID_SHA = "a".repeat(64);

function baseManifest(overrides: Record<string, unknown> = {}) {
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: "2026-12-18T10:00:00.000Z",
    appVersion: "0.1.0",
    schemaVersion: 13,
    databaseFileName: "mylife.db",
    payloadEncoding: "raw-sqlite",
    compression: "none",
    kdf: {
      algorithm: "argon2id",
      saltBase64: VALID_SALT,
      opsLimit: 2,
      memLimit: 64 * 1024 * 1024,
      keyBytes: 32
    },
    crypto: {
      construction: "crypto_secretstream_xchacha20poly1305",
      aadProfile: "envelope-header-v1"
    },
    database: { sizeBytes: 4096, sha256: VALID_SHA },
    attachments: [],
    ...overrides
  };
}

describe("selectExpiredBackupIds", () => {
  it("keeps seven distinct successful local_date slots (newest file per day)", () => {
    const rows = [
      { id: "d1-new", local_date: "2026-12-18", created_at: "2026-12-18T12:00:00.000Z" },
      { id: "d1-old", local_date: "2026-12-18", created_at: "2026-12-18T08:00:00.000Z" },
      { id: "d2", local_date: "2026-12-17", created_at: "2026-12-17T09:00:00.000Z" },
      { id: "d3", local_date: "2026-12-16", created_at: "2026-12-16T09:00:00.000Z" },
      { id: "d4", local_date: "2026-12-15", created_at: "2026-12-15T09:00:00.000Z" },
      { id: "d5", local_date: "2026-12-14", created_at: "2026-12-14T09:00:00.000Z" },
      { id: "d6", local_date: "2026-12-13", created_at: "2026-12-13T09:00:00.000Z" },
      { id: "d7", local_date: "2026-12-12", created_at: "2026-12-12T09:00:00.000Z" },
      { id: "d8", local_date: "2026-12-11", created_at: "2026-12-11T09:00:00.000Z" }
    ];
    const expired = selectExpiredBackupIds(rows, 7);
    expect(expired.sort()).toEqual(["d1-old", "d8"].sort());
  });

  it("expires nothing when at or under retention", () => {
    const rows = [
      { id: "a", local_date: "2026-12-18", created_at: "2026-12-18T12:00:00.000Z" },
      { id: "b", local_date: "2026-12-17", created_at: "2026-12-17T12:00:00.000Z" }
    ];
    expect(selectExpiredBackupIds(rows, 7)).toEqual([]);
  });
});

describe("validateManifest", () => {
  it("accepts optional createdLocalDate and createdTimeZone on v3", () => {
    const manifest = validateManifest(baseManifest({
      createdLocalDate: "2026-12-18",
      createdTimeZone: "Europe/Berlin"
    }));
    expect(manifest.createdLocalDate).toBe("2026-12-18");
    expect(manifest.createdTimeZone).toBe("Europe/Berlin");
  });

  it("accepts older manifests missing local date fields", () => {
    expect(() => validateManifest(baseManifest())).not.toThrow();
  });

  it("rejects invalid local date", () => {
    expect(() => validateManifest(baseManifest({ createdLocalDate: "18-12-2026" }))).toThrow(
      /local date is invalid/
    );
  });

  it("rejects truncated / wrong crypto profile for v3", () => {
    expect(() => validateManifest(baseManifest({
      crypto: {
        construction: "crypto_secretstream_xchacha20poly1305",
        aadProfile: "manifest-canonical-v1"
      }
    }))).toThrow(/crypto construction/);
  });

  it("rejects missing database integrity on v3", () => {
    const value = baseManifest();
    delete (value as { database?: unknown }).database;
    expect(() => validateManifest(value)).toThrow(/unsupported fields|integrity/i);
  });

  it("rejects invalid attachment path (path traversal)", () => {
    expect(() => validateManifest(baseManifest({
      attachments: [{
        path: "book-covers/../etc/passwd",
        sizeBytes: 12,
        sha256: VALID_SHA
      }]
    }))).toThrow(/attachment path/i);
  });
});
