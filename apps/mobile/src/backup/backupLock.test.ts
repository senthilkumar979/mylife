import { beforeEach, describe, expect, it } from "vitest";
import { isBackupLockHeld, resetBackupLockForTests, tryWithBackupLock, withBackupLock } from "./backupLock";

describe("backupLock", () => {
  beforeEach(() => {
    resetBackupLockForTests();
  });

  it("rejects overlapping tryWithBackupLock while work is in flight", async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });

    const first = tryWithBackupLock(async () => {
      await gate;
      return "ok";
    });

    await Promise.resolve();
    expect(isBackupLockHeld()).toBe(true);
    await expect(tryWithBackupLock(async () => "nope")).rejects.toThrow(/already in progress/);

    release();
    await expect(first).resolves.toBe("ok");
    expect(isBackupLockHeld()).toBe(false);
  });

  it("queues withBackupLock callers", async () => {
    const order: string[] = [];
    await Promise.all([
      withBackupLock(async () => {
        order.push("a-start");
        await Promise.resolve();
        order.push("a-end");
      }),
      withBackupLock(async () => {
        order.push("b-start");
        order.push("b-end");
      })
    ]);
    expect(order).toEqual(["a-start", "a-end", "b-start", "b-end"]);
  });
});
