import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { SQLiteDatabase } from "expo-sqlite";
import { tryWithBackupLock } from "../backup/backupLock";
import { DATABASE_VERSION } from "../database/migrations";
import { packCoverAttachment } from "./attachmentCodec";
import {
  mapBook,
  mapBookJournal,
  mapBudget,
  mapExpenseCategory,
  mapExpenseTransaction,
  mapMilestone,
  mapQuickCapture,
  mapQuickTask,
  mapReadingSession,
  mapReflection,
  mapRoutine,
  mapRoutineCompletion,
  mapRoutineDayMark,
  mapRoutineSchedule,
  mapTodayPriority,
  mapWisdom
} from "./fieldMap";
import {
  MYLIFE_EXPORT_FORMAT,
  MYLIFE_EXPORT_FORMAT_VERSION,
  PORTABLE_PREFERENCE_KEYS,
  emptyExportData,
  type MyLifeExportDocument,
  type PortablePreferenceKey
} from "./types";

const APP_VERSION = "0.1.0";

function resolveTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

async function loadPreferences(db: SQLiteDatabase): Promise<Partial<Record<PortablePreferenceKey, string>>> {
  const preferences: Partial<Record<PortablePreferenceKey, string>> = {};
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    const row = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = ?",
      key
    );
    if (row) preferences[key] = row.value;
  }
  return preferences;
}

export async function buildExportDocument(db: SQLiteDatabase): Promise<MyLifeExportDocument> {
  const data = emptyExportData();
  data.preferences = await loadPreferences(db);

  const routines = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM routines ORDER BY created_at");
  data.routines = routines.map(mapRoutine);

  const schedules = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM routine_schedules ORDER BY created_at");
  data.routineSchedules = schedules.map(mapRoutineSchedule);

  const completions = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM routine_completions ORDER BY created_at");
  data.routineCompletions = completions.map(mapRoutineCompletion);

  const marks = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM routine_day_marks ORDER BY created_at");
  data.routineDayMarks = marks.map(mapRoutineDayMark);

  const books = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM books ORDER BY created_at");
  data.books = books.map(mapBook);

  const sessions = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM reading_sessions ORDER BY created_at");
  data.readingSessions = sessions.map(mapReadingSession);

  const journals = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM book_journal_entries ORDER BY created_at");
  data.bookJournalEntries = journals.map(mapBookJournal);

  const captures = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM quick_captures ORDER BY captured_at");
  data.quickCaptures = captures.map(mapQuickCapture);

  const categories = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM expense_categories ORDER BY created_at");
  data.expenseCategories = categories.map(mapExpenseCategory);

  const transactions = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM expense_transactions ORDER BY created_at");
  data.expenseTransactions = transactions.map(mapExpenseTransaction);

  const budgets = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM expense_budgets ORDER BY created_at");
  data.budgets = budgets.map(mapBudget);

  const tasks = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM quick_tasks ORDER BY created_at");
  data.quickTasks = tasks.map(mapQuickTask);

  const priorities = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM today_priorities ORDER BY sort_order");
  data.todayPriorities = priorities.map(mapTodayPriority);

  const wisdom = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM wisdom_items ORDER BY created_at");
  data.wisdomEntries = wisdom.map(mapWisdom);

  const milestones = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM personal_milestones ORDER BY created_at");
  data.personalMilestones = milestones.map(mapMilestone);

  const reflections = await db.getAllAsync<Record<string, unknown>>("SELECT * FROM daily_reflections ORDER BY local_date");
  data.dailyReflections = reflections.map(mapReflection);

  const coverPaths = [...new Set(data.books.map(book => book.coverPath).filter((path): path is string => Boolean(path)))];
  for (const path of coverPaths) {
    data.attachments.push(await packCoverAttachment(path));
  }

  return {
    format: MYLIFE_EXPORT_FORMAT,
    formatVersion: MYLIFE_EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    databaseSchemaVersion: DATABASE_VERSION,
    timezone: resolveTimezone(),
    data
  };
}

export async function exportMyLifeData(db: SQLiteDatabase): Promise<{ uri: string; document: MyLifeExportDocument }> {
  return tryWithBackupLock(async () => {
    const document = await buildExportDocument(db);
    if (!FileSystem.cacheDirectory) throw new Error("Temporary file storage is unavailable");
    const stamp = document.exportedAt.replace(/[:.]/g, "-");
    const uri = `${FileSystem.cacheDirectory}mylife-export-${stamp}.json`;
    await FileSystem.writeAsStringAsync(uri, JSON.stringify(document, null, 2), {
      encoding: FileSystem.EncodingType.UTF8
    });
    return { uri, document };
  });
}

export async function shareExportFile(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is unavailable on this device");
  await Sharing.shareAsync(uri, {
    mimeType: "application/json",
    dialogTitle: "Export MyLife data",
    UTI: "public.json"
  });
}
