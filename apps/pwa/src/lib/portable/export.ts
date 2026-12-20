import { localDb, type LocalRecord } from "@/lib/local/db";
import { todayLocalDate } from "@/lib/dates";
import { isoValue, portableCollections } from "@/lib/portable/collections";
import { previewPortableExport, importPortableExport } from "@/lib/portable/importExport";

export { previewPortableExport, importPortableExport };

export async function createPortableExport(): Promise<Record<string, unknown>> {
  const records = await localDb.records.where("scope").equals("personal").toArray();
  const family = await localDb.records.where("scope").equals("family").toArray();
  const live = records.filter(item => !item.deletedAt);
  const data: Record<string, unknown> = { preferences: {}, attachments: [], notes: [], recurringExpenses: [] };
  for (const name of portableCollections) data[name] = live.filter(item => item.kind === "portable" && item.data.collection === name).map(item => item.data.value);
  data.notes = live.filter(item => item.kind === "portable" && item.data.collection === "notes").map(item => item.data.value);
  const localDate = todayLocalDate();
  const routines = live.filter(item => item.kind === "routine");
  data.routines = routines.map(item => ({
    id: item.remoteId, name: String(item.data.name ?? "Routine"), description: item.data.description ?? null, category: null,
    dailyTarget: 1, isActive: item.data.archived !== true, startDate: null, endDate: null,
    createdAt: isoValue(item.data.createdAt), updatedAt: isoValue(item.data.updatedAt ?? item.updatedAt)
  }));
  const completionMap = new Map((data.routineCompletions as Array<Record<string, unknown>>).map(item => [String(item.id), item]));
  for (const item of routines.filter(record => record.data.completed === true)) {
    const id = `${item.remoteId}:${localDate}`;
    completionMap.set(id, { id, routineId: item.remoteId, localDate, completedAt: isoValue(item.data.updatedAt ?? item.updatedAt), note: null, createdAt: isoValue(item.data.createdAt) });
  }
  data.routineCompletions = [...completionMap.values()];
  data.quickTasks = live.filter(item => item.kind === "task").map(mapTask);
  data.quickCaptures = live.filter(item => item.kind === "capture").map(mapCapture);
  return {
    format: "mylife-export", formatVersion: 1, exportedAt: new Date().toISOString(), appVersion: "pwa-0.3.0",
    databaseSchemaVersion: 13, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, data,
    pwa: { formatVersion: 1, familyRecords: family.filter(item => !item.deletedAt).map(serializeFamily) }
  };
}

function mapTask(item: LocalRecord) {
  return {
    id: item.remoteId, title: String(item.data.title ?? "Task"), description: typeof item.data.description === "string" ? item.data.description : null,
    dueDate: typeof item.data.dueDate === "string" ? item.data.dueDate : null, priority: item.data.priority === "high" || item.data.priority === "low" ? item.data.priority : "normal",
    isCompleted: item.data.isCompleted === true, completedAt: typeof item.data.completedAt === "string" ? item.data.completedAt : null,
    createdAt: isoValue(item.data.createdAt), updatedAt: isoValue(item.data.updatedAt ?? item.updatedAt),
    tags: Array.isArray(item.data.tags) ? item.data.tags : [], recurrence: item.data.recurrence ?? "none"
  };
}

function mapCapture(item: LocalRecord) {
  return {
    id: item.remoteId, content: String(item.data.content ?? ""), type: item.data.type ?? "idea",
    capturedAt: isoValue(item.data.capturedAt ?? item.updatedAt), status: item.data.status === "processed" || item.data.status === "archived" ? item.data.status : "inbox",
    convertedTaskId: typeof item.data.convertedTaskId === "string" ? item.data.convertedTaskId : null,
    convertedKind: item.data.convertedKind === "task" || item.data.convertedKind === "note" || item.data.convertedKind === "readingIdea" ? item.data.convertedKind : null
  };
}

function serializeFamily(item: LocalRecord) {
  return { id: item.remoteId, kind: item.kind, scope: item.scope, ownerId: item.ownerId, data: item.data, version: item.version, updatedAtMs: item.updatedAt };
}
