import Dexie, { type EntityTable } from "dexie";
export interface LocalRecord {
  id: string; remoteId: string; kind: "routine"|"task"|"capture"|"portable";
  scope: "personal"|"family"; ownerId: string; familyId: string;
  updatedAt: number; version: number; deletedAt?: number; data: Record<string,unknown>;
  syncState: "pending"|"synced"|"error";
}
class MyLifeLocalDatabase extends Dexie {
  records!: EntityTable<LocalRecord,"id">;
  constructor() { super("mylife-pwa"); this.version(2).stores({ records:"id, remoteId, kind, scope, ownerId, familyId, updatedAt, syncState" }); }
}
export const localDb = new MyLifeLocalDatabase();