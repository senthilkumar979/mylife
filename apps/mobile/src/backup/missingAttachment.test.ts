import { beforeEach, describe, expect, it, vi } from "vitest";

const fileSystem = vi.hoisted(() => ({
  cacheDirectory: "file:///cache/",
  documentDirectory: "file:///documents/",
  getInfoAsync: vi.fn(),
  deleteAsync: vi.fn(),
  makeDirectoryAsync: vi.fn(),
  moveAsync: vi.fn(),
  copyAsync: vi.fn()
}));

const bookCovers = vi.hoisted(() => ({
  getBookCoverUri: vi.fn()
}));

const sodium = vi.hoisted(() => ({
  deriveKeyArgon2id: vi.fn(),
  encryptFileSecretstream: vi.fn(),
  decryptFileSecretstream: vi.fn(),
  generateSaltBase64: vi.fn(),
  extractBackupPayload: vi.fn(),
  sha256File: vi.fn(),
  packBackupPayloadV3: vi.fn(),
  extractBackupPayloadV3: vi.fn(),
  packBackupContainer: vi.fn(),
  unpackBackupContainer: vi.fn(),
  MEMLIMIT_INTERACTIVE: 64 * 1024 * 1024,
  OPSLIMIT_INTERACTIVE: 2
}));

vi.mock("expo-file-system/legacy", () => fileSystem);
vi.mock("expo-sharing", () => ({ isAvailableAsync: vi.fn(), shareAsync: vi.fn() }));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("../attachments/bookCovers", () => bookCovers);
vi.mock("../widgets/syncTodayWidget", () => ({ syncTodayWidget: vi.fn() }));
vi.mock("../database/migrations", () => ({ DATABASE_VERSION: 13 }));
vi.mock("../../modules/mylife-sodium/src", () => sodium);

const sqlite = vi.hoisted(() => ({
  defaultDatabaseDirectory: "/db/",
  openDatabaseAsync: vi.fn(),
  backupDatabaseAsync: vi.fn()
}));
vi.mock("expo-sqlite", () => sqlite);

import { createEncryptedBackupUnlocked } from "./backupService";

describe("createEncryptedBackup missing attachment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileSystem.deleteAsync.mockResolvedValue(undefined);
    sodium.generateSaltBase64.mockResolvedValue(Buffer.alloc(16, 2).toString("base64"));

    const snapshotDb = {
      getFirstAsync: vi.fn(async (sql: string) => {
        if (sql.includes("integrity_check")) return { integrity_check: "ok" };
        return null;
      }),
      getAllAsync: vi.fn(async (sql: string) => {
        if (sql.includes("cover_path")) {
          return [{ cover_path: "book-covers/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/cover-1-1.jpg" }];
        }
        return [];
      }),
      closeAsync: vi.fn().mockResolvedValue(undefined)
    };
    const sourceDb = {
      getFirstAsync: vi.fn(),
      getAllAsync: vi.fn(),
      closeAsync: vi.fn().mockResolvedValue(undefined)
    };
    sqlite.openDatabaseAsync.mockImplementation(async (name: string) => {
      if (name === "mylife-backup-snapshot.db") return snapshotDb;
      return sourceDb;
    });
    sqlite.backupDatabaseAsync.mockResolvedValue(undefined);
    bookCovers.getBookCoverUri.mockReturnValue(
      "file:///documents/book-covers/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/cover-1-1.jpg"
    );
    fileSystem.getInfoAsync.mockResolvedValue({ exists: false });
  });

  it("fails backup when a referenced book cover is missing", async () => {
    await expect(createEncryptedBackupUnlocked("passphrase", "0.1.0")).rejects.toThrow(
      /referenced book cover is missing/i
    );
    expect(sodium.packBackupPayloadV3).not.toHaveBeenCalled();
  });
});
