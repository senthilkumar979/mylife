import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Unsubscribe } from "firebase/firestore";
import type { UserProfile } from "@/types/domain";
import { getFirestoreDb } from "@/lib/firebase/config";
import { localDb, type LocalRecord } from "@/lib/local/db";
import { classifySyncError } from "@/lib/sync/errors";
import { decideMerge } from "@/lib/sync/merge";
import { collectionPath, convertRemote, localKey, type RecordInput } from "@/lib/sync/recordConvert";

export type { RecordInput };

export async function saveRecord(profile: UserProfile, input: RecordInput, force = false): Promise<LocalRecord> {
  const remoteId = input.id ?? crypto.randomUUID();
  const now = Date.now();
  const key = localKey(input.scope, remoteId);
  const existing = await localDb.records.get(key);
  const ownerId = existing?.ownerId ?? profile.memberId;
  const local: LocalRecord = {
    id: key, remoteId, kind: input.kind, scope: input.scope, ownerId, familyId: profile.familyId,
    updatedAt: now, version: existing?.version ?? 0, data: { ...input.data, id: remoteId }, syncState: "pending"
  };
  await localDb.records.put(local);
  try {
    const db = getFirestoreDb();
    const ref = doc(db, collectionPath(profile, input.scope), remoteId);
    const committed = await runTransaction(db, async tx => {
      const snapshot = await tx.get(ref);
      const remote = snapshot.exists() ? snapshot.data() as Record<string, unknown> : null;
      if (remote?.deletedAt) return { outcome: "deleted" as const, remote };
      if (!force && remote && Number(remote.version ?? 0) > (existing?.version ?? 0) && JSON.stringify(remote.data) !== JSON.stringify(local.data)) {
        return { outcome: "conflict" as const, remote };
      }
      const nextVersion = Number(remote?.version ?? 0) + 1;
      const nextOwner = remote ? String(remote.ownerId) : profile.memberId;
      tx.set(ref, {
        id: remoteId, kind: input.kind, scope: input.scope, ownerId: nextOwner, familyId: profile.familyId,
        data: local.data, version: nextVersion, updatedAt: serverTimestamp(), updatedAtMs: now, deletedAt: null
      });
      return { outcome: "saved" as const, version: nextVersion, updatedAtMs: now, ownerId: nextOwner };
    });
    if (committed.outcome === "deleted") {
      const tombstone = convertRemote(profile, input.scope, remoteId, committed.remote);
      await localDb.records.put(tombstone);
      return tombstone;
    }
    if (committed.outcome === "conflict") {
      const conflicted: LocalRecord = { ...local, syncState: "conflict", conflictRemote: committed.remote };
      await localDb.records.put(conflicted);
      return conflicted;
    }
    const saved = { ...local, ownerId: String(committed.ownerId ?? ownerId), version: Number(committed.version ?? local.version), updatedAt: Number(committed.updatedAtMs ?? now), syncState: "synced" as const };
    await localDb.records.put(saved);
    return saved;
  } catch (error) {
    const failure = classifySyncError(error);
    const pending = { ...local, syncState: failure.kind === "permission" ? "error" as const : "pending" as const };
    await localDb.records.put(pending);
    if (failure.kind === "permission") throw new Error(failure.message);
    return pending;
  }
}

export async function resolveConflict(profile: UserProfile, item: LocalRecord, choice: "local" | "remote"): Promise<LocalRecord> {
  if (!item.conflictRemote) return item;
  if (choice === "remote") {
    const remote = convertRemote(profile, item.scope, item.remoteId, item.conflictRemote);
    await localDb.records.put(remote);
    return remote;
  }
  await localDb.records.put({ ...item, version: Number(item.conflictRemote.version ?? item.version), syncState: "pending", conflictRemote: undefined });
  return saveRecord(profile, { id: item.remoteId, kind: item.kind, scope: item.scope, data: item.data }, true);
}

export function subscribeToRecords(profile: UserProfile, onChange: (records: LocalRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const db = getFirestoreDb();
  let personal: LocalRecord[] = [], family: LocalRecord[] = [], personalReady = false, familyReady = false;
  const publish = async () => {
    if (!personalReady || !familyReady) return;
    const all = [...personal, ...family];
    for (const remote of all) {
      const local = await localDb.records.get(remote.id);
      const decision = decideMerge(local, remote);
      if (decision === "take-remote") await localDb.records.put(remote);
      if (decision === "conflict" && local) {
        await localDb.records.put({
          ...local,
          syncState: "conflict",
          conflictRemote: { kind: remote.kind, ownerId: remote.ownerId, data: remote.data, version: remote.version, updatedAtMs: remote.updatedAt, deletedAt: remote.deletedAt ?? null }
        });
      }
    }
    onChange((await localDb.records.where("familyId").equals(profile.familyId).toArray()).filter(item => !item.deletedAt));
  };
  const a = onSnapshot(collection(db, collectionPath(profile, "personal")), snap => {
    personal = snap.docs.map(d => convertRemote(profile, "personal", d.id, d.data()));
    personalReady = true;
    void publish().catch(error => onError(error as Error));
  }, onError);
  const b = onSnapshot(collection(db, collectionPath(profile, "family")), snap => {
    family = snap.docs.map(d => convertRemote(profile, "family", d.id, d.data()));
    familyReady = true;
    void publish().catch(error => onError(error as Error));
  }, onError);
  return () => { a(); b(); };
}

export async function loadLocalRecords(profile: UserProfile): Promise<LocalRecord[]> {
  return localDb.records.where("familyId").equals(profile.familyId).toArray();
}

export async function removeRecord(profile: UserProfile, item: LocalRecord): Promise<void> {
  const now = Date.now();
  await localDb.records.put({ ...item, deletedAt: now, syncState: "pending" });
  try {
    const db = getFirestoreDb();
    const ref = doc(db, collectionPath(profile, item.scope), item.remoteId);
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const remoteVersion = Number(snap.data().version ?? 0);
      if (remoteVersion > item.version && !snap.data().deletedAt) throw new Error("conflict");
      tx.update(ref, { deletedAt: serverTimestamp(), updatedAtMs: now, version: remoteVersion + 1 });
    });
    await localDb.records.delete(item.id);
  } catch {
    // Tombstone stays queued for the next successful sync.
  }
}
