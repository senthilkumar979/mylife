import { bytesFromBase64, isValidCoverRelativePath, sha256OfBytes } from "./attachmentCodec";
import {
  MYLIFE_EXPORT_FORMAT,
  MYLIFE_EXPORT_FORMAT_VERSION,
  PORTABLE_PREFERENCE_KEYS,
  emptyExportData,
  type ExportData,
  type MyLifeExportDocument,
  type PortablePreferenceKey
} from "./types";

/** Injected so Vitest can validate without loading expo-sqlite / React Native. */
export const APP_DATABASE_VERSION = 13;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function optionalString(value: unknown, label: string): string | null {
  if (value == null) return null;
  if (typeof value !== "string") throw new Error(`${label} must be a string or null`);
  return value;
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${label} must be a boolean`);
  return value;
}

function requireInt(value: unknown, label: string, min?: number, max?: number): number {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be an integer`);
  const number = value as number;
  if (min != null && number < min) throw new Error(`${label} is below the minimum`);
  if (max != null && number > max) throw new Error(`${label} is above the maximum`);
  return number;
}

function requireEnum<T extends string>(value: unknown, label: string, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new Error(`${label} has an unsupported value`);
  }
  return value as T;
}

function requireLocalDate(value: unknown, label: string): string {
  const text = requireString(value, label);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`${label} must be YYYY-MM-DD`);
  return text;
}

function requireIsoDate(value: unknown, label: string): string {
  const text = requireString(value, label);
  if (!Number.isFinite(Date.parse(text))) throw new Error(`${label} must be an ISO-8601 timestamp`);
  return text;
}

function uniqueIds(ids: string[], label: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`Duplicate ${label} id: ${id}`);
    seen.add(id);
  }
}

async function validateAttachments(data: ExportData): Promise<void> {
  const paths = new Set<string>();
  for (const attachment of data.attachments) {
    if (!isRecord(attachment as unknown as Record<string, unknown>) && typeof attachment !== "object") {
      throw new Error("Attachment entry is invalid");
    }
    if (!isValidCoverRelativePath(attachment.path)) throw new Error(`Invalid attachment path: ${attachment.path}`);
    if (paths.has(attachment.path)) throw new Error(`Duplicate attachment path: ${attachment.path}`);
    paths.add(attachment.path);
    if (typeof attachment.mimeType !== "string" || attachment.mimeType.length === 0) {
      throw new Error(`Attachment mimeType is invalid: ${attachment.path}`);
    }
    requireInt(attachment.sizeBytes, "attachment.sizeBytes", 1);
    if (typeof attachment.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(attachment.sha256)) {
      throw new Error(`Attachment sha256 is invalid: ${attachment.path}`);
    }
    if (typeof attachment.contentBase64 !== "string" || attachment.contentBase64.length === 0) {
      throw new Error(`Attachment content is missing: ${attachment.path}`);
    }
    const bytes = bytesFromBase64(attachment.contentBase64);
    if (bytes.length !== attachment.sizeBytes) {
      throw new Error(`Attachment size mismatch: ${attachment.path}`);
    }
    const digest = await sha256OfBytes(bytes);
    if (digest !== attachment.sha256) throw new Error(`Attachment checksum mismatch: ${attachment.path}`);
  }

  for (const book of data.books) {
    if (!book.coverPath) continue;
    if (!paths.has(book.coverPath)) {
      throw new Error(`Book cover attachment is missing for ${book.coverPath}`);
    }
  }
}

function validateRelationships(data: ExportData): void {
  const routineIds = new Set(data.routines.map(item => item.id));
  const bookIds = new Set(data.books.map(item => item.id));
  const taskIds = new Set(data.quickTasks.map(item => item.id));
  const categoryIds = new Set(data.expenseCategories.map(item => item.id));

  for (const item of data.routineSchedules) {
    if (!routineIds.has(item.routineId)) throw new Error(`routineSchedule ${item.id} references missing routine`);
  }
  for (const item of data.routineCompletions) {
    if (!routineIds.has(item.routineId)) throw new Error(`routineCompletion ${item.id} references missing routine`);
  }
  for (const item of data.routineDayMarks) {
    if (!routineIds.has(item.routineId)) throw new Error(`routineDayMark references missing routine ${item.routineId}`);
  }
  for (const item of data.readingSessions) {
    if (!bookIds.has(item.bookId)) throw new Error(`readingSession ${item.id} references missing book`);
  }
  for (const item of data.bookJournalEntries) {
    if (!bookIds.has(item.bookId)) throw new Error(`bookJournalEntry ${item.id} references missing book`);
  }
  for (const item of data.expenseTransactions) {
    if (item.categoryId && !categoryIds.has(item.categoryId)) {
      throw new Error(`expenseTransaction ${item.id} references missing category`);
    }
  }
  for (const item of data.budgets) {
    if (!categoryIds.has(item.categoryId)) throw new Error(`budget ${item.id} references missing category`);
  }
  for (const item of data.todayPriorities) {
    if (!taskIds.has(item.taskId)) throw new Error(`todayPriority references missing task ${item.taskId}`);
  }
  for (const item of data.quickCaptures) {
    if (item.convertedTaskId && !taskIds.has(item.convertedTaskId)) {
      throw new Error(`quickCapture ${item.id} references missing task`);
    }
  }
  for (const item of data.wisdomEntries) {
    if (item.bookId && !bookIds.has(item.bookId)) {
      throw new Error(`wisdomEntry ${item.id} references missing book`);
    }
  }
}

function parsePreferences(value: unknown): ExportData["preferences"] {
  if (!isRecord(value)) throw new Error("preferences must be an object");
  const allowed = new Set<string>(PORTABLE_PREFERENCE_KEYS);
  const result: ExportData["preferences"] = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!allowed.has(key)) throw new Error(`Unsupported preference key: ${key}`);
    if (typeof entry !== "string") throw new Error(`Preference ${key} must be a string`);
    result[key as PortablePreferenceKey] = entry;
  }
  return result;
}

function parseData(value: unknown): ExportData {
  if (!isRecord(value)) throw new Error("Export data is missing");
  const requiredArrays = [
    "routines", "routineSchedules", "routineCompletions", "routineDayMarks", "books",
    "readingSessions", "bookJournalEntries", "quickCaptures", "expenseCategories",
    "expenseTransactions", "budgets", "quickTasks", "todayPriorities", "wisdomEntries",
    "personalMilestones", "dailyReflections", "attachments"
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(value[key])) throw new Error(`data.${key} must be an array`);
  }

  const data = {
    preferences: parsePreferences(value.preferences ?? {}),
    routines: value.routines as ExportData["routines"],
    routineSchedules: value.routineSchedules as ExportData["routineSchedules"],
    routineCompletions: value.routineCompletions as ExportData["routineCompletions"],
    routineDayMarks: value.routineDayMarks as ExportData["routineDayMarks"],
    books: value.books as ExportData["books"],
    readingSessions: value.readingSessions as ExportData["readingSessions"],
    bookJournalEntries: value.bookJournalEntries as ExportData["bookJournalEntries"],
    quickCaptures: value.quickCaptures as ExportData["quickCaptures"],
    expenseCategories: value.expenseCategories as ExportData["expenseCategories"],
    expenseTransactions: value.expenseTransactions as ExportData["expenseTransactions"],
    budgets: value.budgets as ExportData["budgets"],
    quickTasks: value.quickTasks as ExportData["quickTasks"],
    todayPriorities: value.todayPriorities as ExportData["todayPriorities"],
    wisdomEntries: value.wisdomEntries as ExportData["wisdomEntries"],
    personalMilestones: value.personalMilestones as ExportData["personalMilestones"],
    dailyReflections: value.dailyReflections as ExportData["dailyReflections"],
    attachments: value.attachments as ExportData["attachments"]
  };

  for (const routine of data.routines) {
    requireString(routine.id, "routine.id");
    requireString(routine.name, "routine.name");
    requireInt(routine.dailyTarget, "routine.dailyTarget", 1, 100);
    requireBoolean(routine.isActive, "routine.isActive");
    requireIsoDate(routine.createdAt, "routine.createdAt");
    requireIsoDate(routine.updatedAt, "routine.updatedAt");
  }
  uniqueIds(data.routines.map(item => item.id), "routine");

  for (const item of data.expenseTransactions) {
    requireInt(item.amountMinor, "expenseTransaction.amountMinor", 1);
    requireEnum(item.currency, "expenseTransaction.currency", ["EUR", "INR"] as const);
    requireLocalDate(item.occurredOn, "expenseTransaction.occurredOn");
  }
  uniqueIds(data.expenseTransactions.map(item => item.id), "expenseTransaction");

  for (const item of data.budgets) {
    requireInt(item.amountMinor, "budget.amountMinor", 1);
    requireEnum(item.currency, "budget.currency", ["EUR", "INR"] as const);
    requireString(item.month, "budget.month");
    if (!/^\d{4}-\d{2}$/.test(item.month)) throw new Error("budget.month must be YYYY-MM");
  }
  uniqueIds(data.budgets.map(item => item.id), "budget");

  uniqueIds(data.books.map(item => item.id), "book");
  uniqueIds(data.quickTasks.map(item => item.id), "quickTask");
  uniqueIds(data.expenseCategories.map(item => item.id), "expenseCategory");
  uniqueIds(data.quickCaptures.map(item => item.id), "quickCapture");
  uniqueIds(data.wisdomEntries.map(item => item.id), "wisdomEntry");
  uniqueIds(data.personalMilestones.map(item => item.id), "personalMilestone");
  uniqueIds(data.routineSchedules.map(item => item.id), "routineSchedule");
  uniqueIds(data.routineCompletions.map(item => item.id), "routineCompletion");
  uniqueIds(data.readingSessions.map(item => item.id), "readingSession");
  uniqueIds(data.bookJournalEntries.map(item => item.id), "bookJournalEntry");
  uniqueIds(data.todayPriorities.map(item => item.taskId), "todayPriority");
  uniqueIds(data.dailyReflections.map(item => item.localDate), "dailyReflection");
  uniqueIds(
    data.routineDayMarks.map(item => `${item.routineId}:${item.localDate}`),
    "routineDayMark"
  );

  validateRelationships(data);
  return data;
}

/** Parse raw JSON text into a validated export document. */
export async function parseAndValidateExportJson(raw: string): Promise<MyLifeExportDocument> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("Import file is not valid JSON");
  }
  return validateExportDocument(parsed);
}

export async function validateExportDocument(value: unknown): Promise<MyLifeExportDocument> {
  if (!isRecord(value)) throw new Error("Export document is invalid");
  if (value.format !== MYLIFE_EXPORT_FORMAT) throw new Error("Not a MyLife export file");
  if (value.formatVersion !== MYLIFE_EXPORT_FORMAT_VERSION) {
    throw new Error(`Unsupported export format version: ${String(value.formatVersion)}`);
  }
  const databaseSchemaVersion = requireInt(value.databaseSchemaVersion, "databaseSchemaVersion", 1);
  if (databaseSchemaVersion > APP_DATABASE_VERSION) {
    throw new Error(
      `Export database schema ${databaseSchemaVersion} is newer than this app (${APP_DATABASE_VERSION})`
    );
  }
  const document: MyLifeExportDocument = {
    format: MYLIFE_EXPORT_FORMAT,
    formatVersion: MYLIFE_EXPORT_FORMAT_VERSION,
    exportedAt: requireIsoDate(value.exportedAt, "exportedAt"),
    appVersion: requireString(value.appVersion, "appVersion"),
    databaseSchemaVersion,
    timezone: requireString(value.timezone, "timezone"),
    data: parseData(value.data)
  };
  await validateAttachments(document.data);
  return document;
}

export { emptyExportData };
