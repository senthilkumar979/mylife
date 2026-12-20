import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import type { UserProfile } from "@/types/domain";
import { getFirestoreDb } from "@/lib/firebase/config";
import { localDb } from "@/lib/local/db";
import { classifySyncError } from "@/lib/sync/errors";
import { collectionPath } from "@/lib/sync/recordConvert";
import { saveRecord } from "@/lib/sync/records";

export interface FlushResult {
  flushed: number;
  failed: number;
  lastError?: string;
}

export async function flushPending(profile: UserProfile): Promise<FlushResult> {
  const pending = await localDb.records.where("syncState").anyOf("pending", "error").toArray();
  let flushed = 0, failed = 0, lastError: string | undefined;
  for (const item of pending) {
    if (item.familyId !== profile.familyId) continue;
    try {
      if (item.deletedAt) {
        const ref = doc(getFirestoreDb(), collectionPath(profile, item.scope), item.remoteId);
        await runTransaction(getFirestoreDb(), async tx => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const remote = snap.data();
          if (Number(remote.updatedAtMs ?? 0) > (item.deletedAt ?? 0) && !remote.deletedAt) throw new Error("conflict");
          tx.update(ref, { deletedAt: serverTimestamp(), updatedAtMs: item.deletedAt, version: Number(remote.version ?? 0) + 1 });
        });
        await localDb.records.delete(item.id);
      } else {
        await saveRecord(profile, { id: item.remoteId, kind: item.kind, scope: item.scope, data: item.data });
      }
      flushed += 1;
    } catch (error) {
      failed += 1;
      lastError = classifySyncError(error).message;
    }
  }
  return { flushed, failed, lastError };
}

export async function countPending(familyId: string): Promise<number> {
  const rows = await localDb.records.where("familyId").equals(familyId).toArray();
  return rows.filter(item => item.syncState === "pending" || item.syncState === "error" || item.syncState === "conflict").length;
}
