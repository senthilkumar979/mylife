import type { UserProfile } from "@/types/domain";
import type { LocalRecord } from "@/lib/local/db";

export function localKey(scope: string, remoteId: string): string {
  return `${scope}:${remoteId}`;
}

export function collectionPath(profile: UserProfile, scope: "personal" | "family"): string {
  return scope === "personal" ? `members/${profile.memberId}/records` : `families/${profile.familyId}/records`;
}

export function convertRemote(profile: UserProfile, scope: "personal" | "family", docId: string, data: Record<string, unknown>): LocalRecord {
  return {
    id: localKey(scope, docId),
    remoteId: docId,
    kind: (data.kind as LocalRecord["kind"]) ?? "portable",
    scope,
    ownerId: String(data.ownerId ?? profile.memberId),
    familyId: profile.familyId,
    updatedAt: Number(data.updatedAtMs ?? Date.now()),
    version: Number(data.version ?? 1),
    data: (data.data as Record<string, unknown>) ?? {},
    deletedAt: data.deletedAt ? Date.now() : undefined,
    syncState: "synced"
  };
}

export interface RecordInput {
  id?: string;
  kind: LocalRecord["kind"];
  scope: "personal" | "family";
  data: Record<string, unknown>;
}
