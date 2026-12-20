export const portableCollections = [
  "routines", "routineSchedules", "routineCompletions", "routineDayMarks", "books", "readingSessions",
  "bookJournalEntries", "quickCaptures", "expenseCategories", "expenseTransactions", "budgets",
  "quickTasks", "todayPriorities", "wisdomEntries", "personalMilestones", "dailyReflections"
] as const;

export type PortableCollectionName = typeof portableCollections[number];

export function isoValue(value: unknown): string {
  return typeof value === "string" ? value : new Date(typeof value === "number" ? value : Date.now()).toISOString();
}
