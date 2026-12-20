import { describe, expect, it } from "vitest";
import { decideMerge } from "../../src/lib/sync/merge";
import type { LocalRecord } from "../../src/lib/local/db";

function record(partial: Partial<LocalRecord>): LocalRecord {
  return {
    id: "personal:1", remoteId: "1", kind: "task", scope: "personal", ownerId: "m", familyId: "f",
    updatedAt: 10, version: 1, data: { title: "A" }, syncState: "synced", ...partial
  };
}

describe("decideMerge", () => {
  it("takes remote when there is no local copy", () => {
    expect(decideMerge(undefined, record({}))).toBe("take-remote");
  });
  it("keeps a pending local edit when versions match", () => {
    expect(decideMerge(record({ syncState: "pending", data: { title: "B" } }), record({ data: { title: "A" } }))).toBe("keep-local");
  });
  it("flags a conflict when remote version advanced during a pending edit", () => {
    expect(decideMerge(record({ syncState: "pending", version: 1, data: { title: "B" } }), record({ version: 2, data: { title: "C" } }))).toBe("conflict");
  });
  it("lets a remote tombstone win over a pending edit", () => {
    expect(decideMerge(record({ syncState: "pending" }), record({ deletedAt: 20 }))).toBe("take-remote");
  });
});
