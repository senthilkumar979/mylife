import Dexie, { type EntityTable } from "dexie";

export interface LocalRecord {
  id: string;
  ownerId: string;
  scope: "personal" | "family";
  familyId?: string;
  updatedAt: string;
  deletedAt?: string;
  payload: Record<string, unknown>;
  syncState: "local" | "pending" | "synced" | "error";
}

class MyLifeLocalDatabase extends Dexie {
  records!: EntityTable<LocalRecord, "id">;

  constructor() {
    super("mylife-pwa");
    this.version(1).stores({
      records: "id, ownerId, scope, familyId, updatedAt, syncState"
    });
  }
}

export const localDb = new MyLifeLocalDatabase();
