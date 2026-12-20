import Dexie, { type EntityTable } from "dexie";

export interface LocalRecord {
  id: string;
  remoteId: string;
  kind: "routine" | "task" | "capture" | "portable";
  scope: "personal" | "family";
  ownerId: string;
  familyId: string;
  updatedAt: number;
  version: number;
  deletedAt?: number;
  data: Record<string, unknown>;
  syncState: "pending" | "synced" | "error" | "conflict";
  conflictRemote?: Record<string, unknown>;
}

export interface CachedProfile {
  id: string;
  memberId: string;
  familyId: string;
  role: "owner" | "member";
  displayName: string;
}

export interface LocalPreference {
  id: string;
  value: string;
}

class MyLifeLocalDatabase extends Dexie {
  records!: EntityTable<LocalRecord, "id">;
  profiles!: EntityTable<CachedProfile, "id">;
  preferences!: EntityTable<LocalPreference, "id">;

  constructor() {
    super("mylife-pwa");
    this.version(2).stores({
      records: "id,remoteId,kind,scope,ownerId,familyId,updatedAt,version,syncState",
      profiles: "id,memberId,familyId"
    });
    this.version(3).stores({
      records: "id,remoteId,kind,scope,ownerId,familyId,updatedAt,version,syncState",
      profiles: "id,memberId,familyId",
      preferences: "id"
    }).upgrade(async () => {
      // Keep existing records and profiles. Version 3 only adds preferences.
    });
  }
}

export const localDb = new MyLifeLocalDatabase();
