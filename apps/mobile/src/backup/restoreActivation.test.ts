import { beforeEach, describe, expect, it, vi } from "vitest";

const fileSystem = vi.hoisted(() => ({
  documentDirectory: "file:///documents/",
  getInfoAsync: vi.fn(),
  makeDirectoryAsync: vi.fn(),
  moveAsync: vi.fn(),
  deleteAsync: vi.fn()
}));

type DbHandle = {
  getFirstAsync: ReturnType<typeof vi.fn>;
  getAllAsync: ReturnType<typeof vi.fn>;
  closeAsync: ReturnType<typeof vi.fn>;
};

const sqlite = vi.hoisted(() => {
  const handles: DbHandle[] = [];
  return {
    handles,
    openDatabaseAsync: vi.fn(),
    backupDatabaseAsync: vi.fn()
  };
});

vi.mock("expo-file-system/legacy", () => fileSystem);
vi.mock("expo-sqlite", () => sqlite);
vi.mock("../database/migrations", () => ({ DATABASE_VERSION: 13 }));

import { activateVerifiedRestore } from "./restoreActivation";
import type { BackupManifest } from "./format";

function manifestFixture(): BackupManifest {
  return {
    formatVersion: 3,
    createdAt: "2026-12-18T10:00:00.000Z",
    appVersion: "0.1.0",
    schemaVersion: 13,
    databaseFileName: "mylife.db",
    payloadEncoding: "raw-sqlite",
    compression: "none",
    kdf: {
      algorithm: "argon2id",
      saltBase64: Buffer.alloc(16, 1).toString("base64"),
      opsLimit: 2,
      memLimit: 64 * 1024 * 1024,
      keyBytes: 32
    },
    crypto: {
      construction: "crypto_secretstream_xchacha20poly1305",
      aadProfile: "envelope-header-v1"
    },
    database: { sizeBytes: 100, sha256: "a".repeat(64) },
    attachments: []
  };
}

describe("activateVerifiedRestore rollback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqlite.handles.length = 0;
    fileSystem.getInfoAsync.mockResolvedValue({ exists: false });
    fileSystem.deleteAsync.mockResolvedValue(undefined);
    fileSystem.moveAsync.mockResolvedValue(undefined);

    sqlite.openDatabaseAsync.mockImplementation(async () => {
      const handle: DbHandle = {
        getFirstAsync: vi.fn(async (sql: string) => {
          if (sql.includes("integrity_check")) return { integrity_check: "ok" };
          if (sql.includes("user_version")) return { user_version: 13 };
          return null;
        }),
        getAllAsync: vi.fn(async (sql: string) => {
          if (sql.includes("foreign_key_check")) return [];
          if (sql.includes("cover_path")) return [];
          return [];
        }),
        closeAsync: vi.fn().mockResolvedValue(undefined)
      };
      sqlite.handles.push(handle);
      return handle;
    });
  });

  it("rolls back to the safety DB when live activation throws", async () => {
    let activationCalls = 0;
    sqlite.backupDatabaseAsync.mockImplementation(async () => {
      activationCalls += 1;
      // 1 = safety copy from live, 2 = activate into live (fail), 3 = rollback
      if (activationCalls === 2) throw new Error("activation boom");
    });

    await expect(
      activateVerifiedRestore("/tmp/restore.db", manifestFixture())
    ).rejects.toThrow(/Restore activation failed: activation boom.*Previous data rollback completed/);

    expect(activationCalls).toBe(3);
    expect(sqlite.backupDatabaseAsync).toHaveBeenCalledTimes(3);
  });
});
