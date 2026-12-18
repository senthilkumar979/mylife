import { beforeEach, describe, expect, it, vi } from "vitest";

const fileSystem = vi.hoisted(() => ({
  documentDirectory: "file:///documents/",
  getInfoAsync: vi.fn(),
  makeDirectoryAsync: vi.fn(),
  copyAsync: vi.fn(),
  deleteAsync: vi.fn()
}));

const passphraseStore = vi.hoisted(() => ({
  readRememberedPassphrase: vi.fn()
}));

const backupService = vi.hoisted(() => ({
  createEncryptedBackupUnlocked: vi.fn(),
  shareBackup: vi.fn()
}));

vi.mock("expo-file-system/legacy", () => fileSystem);
vi.mock("./passphraseStore", () => passphraseStore);
vi.mock("./backupService", () => backupService);

import { resetBackupLockForTests } from "./backupLock";
import {
  deleteDailyBackup,
  getLastDailyBackupError,
  pruneOldBackups,
  runDailyBackupIfDue,
  runDailyBackupNow
} from "./dailyBackupService";

type StateRow = { key: string; value: string };
type HistoryRow = {
  id: string;
  created_at: string;
  local_date: string;
  file_name: string;
  size_bytes: number;
  kind?: string;
};

function createMockDb(initial?: { state?: StateRow[]; history?: HistoryRow[] }) {
  const state = new Map((initial?.state ?? []).map(row => [row.key, row.value]));
  const history: HistoryRow[] = [...(initial?.history ?? [])];

  return {
    history,
    state,
    getFirstAsync: vi.fn(async (sql: string, ...params: unknown[]) => {
      if (sql.includes("backup_state") && sql.includes("WHERE key")) {
        const key = String(params[0]);
        const value = state.get(key);
        return value === undefined ? null : { value };
      }
      return null;
    }),
    getAllAsync: vi.fn(async (sql: string) => {
      if (sql.includes("backup_history")) {
        return history
          .filter(row => (row.kind ?? "daily") === "daily")
          .map(({ id, created_at, local_date, file_name, size_bytes }) => ({
            id, created_at, local_date, file_name, size_bytes
          }));
      }
      return [];
    }),
    runAsync: vi.fn(async (sql: string, ...params: unknown[]) => {
      if (sql.startsWith("INSERT INTO backup_state")) {
        const key = String(params[0]);
        const value = String(params[1]);
        state.set(key, value);
        return;
      }
      if (sql.startsWith("DELETE FROM backup_state")) {
        state.delete(String(params[0]));
        return;
      }
      if (sql.startsWith("INSERT INTO backup_history")) {
        history.push({
          id: String(params[0]),
          created_at: String(params[1]),
          local_date: String(params[2]),
          file_name: String(params[3]),
          size_bytes: Number(params[4]),
          kind: "daily"
        });
        return;
      }
      if (sql.startsWith("DELETE FROM backup_history")) {
        const id = String(params[0]);
        const index = history.findIndex(row => row.id === id);
        if (index >= 0) history.splice(index, 1);
      }
    })
  };
}

describe("dailyBackupService attempt policy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetBackupLockForTests();
    fileSystem.getInfoAsync.mockImplementation(async (uri: string) => {
      if (uri.endsWith("MyLifeBackups/")) return { exists: true, isDirectory: true };
      return { exists: true, size: 2048 };
    });
    fileSystem.copyAsync.mockResolvedValue(undefined);
    fileSystem.deleteAsync.mockResolvedValue(undefined);
    passphraseStore.readRememberedPassphrase.mockResolvedValue({
      status: "ok",
      passphrase: "test-pass"
    });
  });

  it("allows same-day retry after a failed automatic run", async () => {
    const db = createMockDb();
    backupService.createEncryptedBackupUnlocked
      .mockRejectedValueOnce(new Error("disk full"))
      .mockResolvedValueOnce({
        uri: "file:///cache/backup.mylife",
        manifest: {
          createdAt: "2026-12-18T15:00:00.000Z",
          createdLocalDate: "2026-12-18"
        }
      });

    await expect(runDailyBackupIfDue(db as never)).rejects.toThrow(/disk full/);
    expect(await getLastDailyBackupError(db as never)).toMatch(/disk full/);

    const retry = await runDailyBackupIfDue(db as never);
    expect(retry.status).toBe("created");
    expect(db.state.get("last_success_local_date")).toBe("2026-12-18");
    expect(await getLastDailyBackupError(db as never)).toBeNull();
  });

  it("blocks further automatic runs after a same-day success", async () => {
    const db = createMockDb({
      state: [
        { key: "last_success_at", value: "2026-12-18T09:00:00.000Z" },
        { key: "last_success_local_date", value: "2026-12-18" }
      ]
    });
    const result = await runDailyBackupIfDue(db as never);
    expect(result.status).toBe("already-attempted");
    expect(backupService.createEncryptedBackupUnlocked).not.toHaveBeenCalled();
  });

  it("does not insert history or prune when create fails", async () => {
    const historySeed: HistoryRow[] = [
      {
        id: "keep",
        created_at: "2026-12-17T09:00:00.000Z",
        local_date: "2026-12-17",
        file_name: "keep.mylife",
        size_bytes: 100,
        kind: "daily"
      }
    ];
    const db = createMockDb({ history: historySeed });
    backupService.createEncryptedBackupUnlocked.mockRejectedValue(new Error("encrypt failed"));

    await expect(runDailyBackupNow(db as never)).rejects.toThrow(/encrypt failed/);
    expect(db.history).toHaveLength(1);
    expect(db.history[0].id).toBe("keep");
  });
});

describe("deleteDailyBackup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetBackupLockForTests();
    fileSystem.documentDirectory = "file:///documents/";
    fileSystem.deleteAsync.mockResolvedValue(undefined);
  });

  it("deletes only the selected app-local archive and its history row", async () => {
    const fileName = "mylife-daily-2026-12-18-1797590000000.mylife";
    const db = createMockDb({
      history: [{
        id: fileName,
        created_at: "2026-12-18T10:00:00.000Z",
        local_date: "2026-12-18",
        file_name: fileName,
        size_bytes: 2048,
        kind: "daily"
      }]
    });

    await deleteDailyBackup(db as never, {
      id: fileName,
      created_at: "2026-12-18T10:00:00.000Z",
      local_date: "2026-12-18",
      file_name: fileName,
      size_bytes: 2048
    });

    expect(fileSystem.deleteAsync).toHaveBeenCalledWith(
      "file:///documents/MyLifeBackups/" + fileName,
      { idempotent: true }
    );
    expect(db.history).toHaveLength(0);
  });

  it("rejects filenames that could escape the backup directory", async () => {
    const db = createMockDb();
    await expect(deleteDailyBackup(db as never, {
      id: "../important.db",
      created_at: "2026-12-18T10:00:00.000Z",
      local_date: "2026-12-18",
      file_name: "../important.db",
      size_bytes: 10
    })).rejects.toThrow(/invalid local filename/i);

    expect(fileSystem.deleteAsync).not.toHaveBeenCalled();
    expect(db.runAsync).not.toHaveBeenCalled();
  });
});

describe("pruneOldBackups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileSystem.documentDirectory = "file:///documents/";
  });

  it("keeps history row when file delete fails", async () => {
    const history: HistoryRow[] = [];
    for (let day = 1; day <= 9; day += 1) {
      const localDate = `2026-12-${String(day).padStart(2, "0")}`;
      history.push({
        id: `id-${localDate}`,
        created_at: `${localDate}T10:00:00.000Z`,
        local_date: localDate,
        file_name: `${localDate}.mylife`,
        size_bytes: 10,
        kind: "daily"
      });
    }
    const db = createMockDb({ history });
    fileSystem.deleteAsync.mockRejectedValue(new Error("permission denied"));

    await pruneOldBackups(db as never);
    expect(db.history.length).toBe(9);
    expect(fileSystem.deleteAsync).toHaveBeenCalled();
  });

  it("removes expired day files and history when delete succeeds", async () => {
    const history: HistoryRow[] = [];
    for (let day = 10; day <= 18; day += 1) {
      const localDate = `2026-12-${day}`;
      history.push({
        id: `id-${localDate}`,
        created_at: `${localDate}T10:00:00.000Z`,
        local_date: localDate,
        file_name: `${localDate}.mylife`,
        size_bytes: 10,
        kind: "daily"
      });
    }
    const db = createMockDb({ history });
    fileSystem.deleteAsync.mockResolvedValue(undefined);

    await pruneOldBackups(db as never);
    expect(db.history).toHaveLength(7);
    expect(db.history.map(row => row.local_date)).not.toContain("2026-12-10");
    expect(db.history.map(row => row.local_date)).not.toContain("2026-12-11");
  });
});
