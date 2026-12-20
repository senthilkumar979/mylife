import type { LocalRecord } from "@/lib/local/db";

export type PortableCollection =
  | "routines"
  | "routineSchedules"
  | "routineCompletions"
  | "routineDayMarks"
  | "books"
  | "readingSessions"
  | "bookJournalEntries"
  | "quickCaptures"
  | "expenseCategories"
  | "expenseTransactions"
  | "budgets"
  | "quickTasks"
  | "todayPriorities"
  | "wisdomEntries"
  | "personalMilestones"
  | "dailyReflections"
  | "notes"
  | "recurringExpenses";

export function activeRecords(records: LocalRecord[]): LocalRecord[] {
  return records.filter(item => !item.deletedAt);
}

export function recordsOfKind(records: LocalRecord[], kind: LocalRecord["kind"]): LocalRecord[] {
  return records.filter(item => item.kind === kind && !item.deletedAt);
}

export function portableValue(record: LocalRecord): Record<string, unknown> {
  const value = record.data.value;
  return value && typeof value === "object" ? (value as Record<string, unknown>) : record.data;
}

export function portableRecords(records: LocalRecord[], collection: PortableCollection): LocalRecord[] {
  return records.filter(item => item.kind === "portable" && item.data.collection === collection && !item.deletedAt);
}

export function textOf(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function boolOf(value: unknown): boolean {
  return value === true;
}

export function numberOf(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
