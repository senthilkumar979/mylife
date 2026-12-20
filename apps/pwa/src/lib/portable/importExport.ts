import { localDb, type LocalRecord } from "@/lib/local/db";
import { portableCollections } from "@/lib/portable/collections";

export interface ImportPreview {
  count: number;
  collections: number;
  duplicates: number;
}

function asDoc(value: unknown): { data: Record<string, unknown> } {
  if (!value || typeof value !== "object") throw new Error("Invalid MyLife export.");
  const doc = value as Record<string, unknown>;
  const data = doc.data as Record<string, unknown> | undefined;
  if (doc.format !== "mylife-export" || doc.formatVersion !== 1 || !data || typeof data !== "object") {
    throw new Error("This is not a supported MyLife export v1 file.");
  }
  return { data };
}

function stableId(name: string, value: Record<string, unknown>): string {
  if (typeof value.id === "string") return value.id;
  if (name === "routineDayMarks") return `${String(value.routineId)}:${String(value.localDate)}`;
  if (name === "todayPriorities") return `${String(value.taskId)}:${String(value.localDate)}`;
  if (name === "dailyReflections") return String(value.localDate ?? "");
  return "";
}

export function previewPortableExport(value: unknown): ImportPreview {
  const { data } = asDoc(value);
  let count = 0, collections = 0, duplicates = 0;
  const seen = new Set<string>();
  for (const name of [...portableCollections, "notes"] as const) {
    const list = data[name];
    if (name !== "notes" && !Array.isArray(list)) throw new Error(`Export is missing ${name}.`);
    if (!Array.isArray(list)) continue;
    collections += 1;
    for (const item of list) {
      if (!item || typeof item !== "object") throw new Error(`Invalid record in ${name}.`);
      const id = stableId(name, item as Record<string, unknown>);
      if (!id) throw new Error(`Record in ${name} has no stable identifier.`);
      if (seen.has(`${name}:${id}`)) duplicates += 1;
      seen.add(`${name}:${id}`);
      count += 1;
    }
  }
  return { count, collections, duplicates };
}

export async function importPortableExport(
  value: unknown,
  save: (input: { id: string; kind: LocalRecord["kind"]; scope: "personal"; data: Record<string, unknown> }) => Promise<unknown>,
  options: { skipExisting?: boolean } = {}
): Promise<number> {
  previewPortableExport(value);
  const { data } = asDoc(value);
  let imported = 0;
  for (const name of [...portableCollections, "notes"] as const) {
    const list = data[name];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const record = item as Record<string, unknown>;
      const id = stableId(name, record);
      const existing = await localDb.records.get(`personal:${id}`);
      if (options.skipExisting && existing && !existing.deletedAt) continue;
      const kind: LocalRecord["kind"] = name === "routines" ? "routine" : name === "quickTasks" ? "task" : name === "quickCaptures" ? "capture" : "portable";
      await save({ id, kind, scope: "personal", data: kind === "portable" ? { collection: name, value: record } : record });
      imported += 1;
    }
  }
  return imported;
}
