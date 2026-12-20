import type { LocalRecord } from "@/lib/local/db";

export type MergeDecision = "keep-local" | "take-remote" | "conflict";

export function decideMerge(local: LocalRecord | undefined, remote: LocalRecord): MergeDecision {
  if (!local) return "take-remote";
  if (remote.deletedAt && local.syncState === "pending" && !local.deletedAt) return "take-remote";
  if (local.syncState !== "pending") {
    return local.updatedAt <= remote.updatedAt || local.version <= remote.version ? "take-remote" : "keep-local";
  }
  if (remote.version > local.version && JSON.stringify(local.data) !== JSON.stringify(remote.data)) return "conflict";
  if (local.deletedAt && remote.updatedAt > (local.deletedAt ?? 0)) return "take-remote";
  return "keep-local";
}
