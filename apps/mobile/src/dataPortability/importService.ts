import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import type { SQLiteDatabase } from "expo-sqlite";
import { tryWithBackupLock } from "../backup/backupLock";
import { syncRoutineNotifications } from "../notifications/routineNotifications";
import { syncTodayWidget } from "../widgets/syncTodayWidget";
import { materializeCoverAttachment } from "./attachmentCodec";
import {
  bookJournalToRow,
  bookToRow,
  budgetToRow,
  expenseCategoryToRow,
  expenseTransactionToRow,
  milestoneToRow,
  quickCaptureToRow,
  quickTaskToRow,
  readingSessionToRow,
  reflectionToRow,
  routineCompletionToRow,
  routineDayMarkToRow,
  routineScheduleToRow,
  routineToRow,
  todayPriorityToRow,
  wisdomToRow
} from "./fieldMap";
import { previewImport } from "./importAnalyze";
import { parseAndValidateExportJson } from "./schema";
import {
  PORTABLE_PREFERENCE_KEYS,
  type ImportApplyResult,
  type ImportItemDecision,
  type ImportPreview,
  type MyLifeExportDocument
} from "./types";

export async function pickExportFile(): Promise<string> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "public.json", "text/json", "*/*"],
    copyToCacheDirectory: true,
    multiple: false
  });
  if (result.canceled || !result.assets?.[0]?.uri) throw new Error("No export file selected");
  return result.assets[0].uri;
}

export async function loadExportDocument(fileUri: string): Promise<MyLifeExportDocument> {
  const raw = await FileSystem.readAsStringAsync(fileUri, { encoding: FileSystem.EncodingType.UTF8 });
  return parseAndValidateExportJson(raw);
}

export async function previewExportImport(
  db: SQLiteDatabase,
  document: MyLifeExportDocument,
  mode: "merge" | "replace"
): Promise<ImportPreview> {
  return previewImport(db, document, mode);
}

function decisionMap(decisions: ImportItemDecision[]): Map<string, ImportItemDecision> {
  return new Map(decisions.map(item => [`${item.collection}:${item.id}`, item]));
}

function shouldImport(map: Map<string, ImportItemDecision>, collection: string, id: string): boolean {
  return map.get(`${collection}:${id}`)?.action === "import";
}

async function clearPortableDomain(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    DELETE FROM today_priorities;
    DELETE FROM routine_day_marks;
    DELETE FROM routine_completions;
    DELETE FROM routine_schedules;
    DELETE FROM quick_captures;
    DELETE FROM reading_sessions;
    DELETE FROM book_journal_entries;
    DELETE FROM wisdom_items;
    DELETE FROM expense_transactions;
    DELETE FROM expense_budgets;
    DELETE FROM expense_categories;
    DELETE FROM personal_milestones;
    DELETE FROM daily_reflections;
    DELETE FROM quick_tasks;
    DELETE FROM books;
    DELETE FROM routines;
  `);
  for (const key of PORTABLE_PREFERENCE_KEYS) {
    await db.runAsync("DELETE FROM app_meta WHERE key = ?", key);
  }
}

async function insertPortableRows(
  db: SQLiteDatabase,
  document: MyLifeExportDocument,
  map: Map<string, ImportItemDecision> | null
): Promise<void> {
  const data = document.data;
  const allow = (collection: string, id: string) => map == null || shouldImport(map, collection, id);

  for (const [key, value] of Object.entries(data.preferences)) {
    if (!allow("preferences", key)) continue;
    await db.runAsync(
      "INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      key,
      value as string
    );
  }

  for (const item of data.routines) {
    if (!allow("routines", item.id)) continue;
    await db.runAsync(
      `INSERT INTO routines
        (id, name, description, category, daily_target, is_active, start_date, end_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...routineToRow(item)
    );
  }
  for (const item of data.routineSchedules) {
    if (!allow("routineSchedules", item.id)) continue;
    await db.runAsync(
      `INSERT INTO routine_schedules (id, routine_id, local_time, weekdays_mask, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      ...routineScheduleToRow(item)
    );
  }
  for (const item of data.routineCompletions) {
    if (!allow("routineCompletions", item.id)) continue;
    await db.runAsync(
      `INSERT INTO routine_completions (id, routine_id, local_date, completed_at, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ...routineCompletionToRow(item)
    );
  }
  for (const item of data.routineDayMarks) {
    const id = `${item.routineId}:${item.localDate}`;
    if (!allow("routineDayMarks", id)) continue;
    await db.runAsync(
      `INSERT INTO routine_day_marks (routine_id, local_date, mark, note, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      ...routineDayMarkToRow(item)
    );
  }
  for (const item of data.books) {
    if (!allow("books", item.id)) continue;
    await db.runAsync(
      `INSERT INTO books
        (id, title, author, total_pages, current_page, cover_path, genre, language, isbn, status, rating,
         started_on, completed_on, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...bookToRow(item)
    );
  }
  for (const item of data.readingSessions) {
    if (!allow("readingSessions", item.id)) continue;
    await db.runAsync(
      `INSERT INTO reading_sessions
        (id, book_id, session_date, start_page, end_page, pages_read, duration_minutes, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...readingSessionToRow(item)
    );
  }
  for (const item of data.bookJournalEntries) {
    if (!allow("bookJournalEntries", item.id)) continue;
    await db.runAsync(
      `INSERT INTO book_journal_entries
        (id, book_id, type, content, page_reference, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...bookJournalToRow(item)
    );
  }
  for (const item of data.expenseCategories) {
    if (!allow("expenseCategories", item.id)) continue;
    await db.runAsync(
      `INSERT INTO expense_categories
        (id, name, type, is_builtin, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...expenseCategoryToRow(item)
    );
  }
  for (const item of data.expenseTransactions) {
    if (!allow("expenseTransactions", item.id)) continue;
    await db.runAsync(
      `INSERT INTO expense_transactions
        (id, type, amount_minor, currency, category_id, description, occurred_on, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...expenseTransactionToRow(item)
    );
  }
  for (const item of data.budgets) {
    if (!allow("budgets", item.id)) continue;
    await db.runAsync(
      `INSERT INTO expense_budgets
        (id, category_id, currency, month, amount_minor, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...budgetToRow(item)
    );
  }
  for (const item of data.quickTasks) {
    if (!allow("quickTasks", item.id)) continue;
    await db.runAsync(
      `INSERT INTO quick_tasks
        (id, title, description, due_date, priority, is_completed, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...quickTaskToRow(item)
    );
  }
  for (const item of data.todayPriorities) {
    if (!allow("todayPriorities", item.taskId)) continue;
    await db.runAsync(
      `INSERT INTO today_priorities (task_id, local_date, sort_order, created_at)
       VALUES (?, ?, ?, ?)`,
      ...todayPriorityToRow(item)
    );
  }
  for (const item of data.quickCaptures) {
    if (!allow("quickCaptures", item.id)) continue;
    await db.runAsync(
      `INSERT INTO quick_captures
        (id, content, type, captured_at, status, converted_task_id, converted_kind)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...quickCaptureToRow(item)
    );
  }
  for (const item of data.wisdomEntries) {
    if (!allow("wisdomEntries", item.id)) continue;
    await db.runAsync(
      `INSERT INTO wisdom_items
        (id, kind, content, source_title, source_author, language, translation, explanation, book_id,
         is_favorite, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...wisdomToRow(item)
    );
  }
  for (const item of data.personalMilestones) {
    if (!allow("personalMilestones", item.id)) continue;
    await db.runAsync(
      `INSERT INTO personal_milestones
        (id, title, description, category, target_date, progress, status, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...milestoneToRow(item)
    );
  }
  for (const item of data.dailyReflections) {
    if (!allow("dailyReflections", item.localDate)) continue;
    await db.runAsync(
      `INSERT INTO daily_reflections
        (local_date, went_well, improve, learned, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ...reflectionToRow(item)
    );
  }
}

async function writeAttachmentsForImport(
  document: MyLifeExportDocument,
  map: Map<string, ImportItemDecision> | null
): Promise<void> {
  const importedBookIds = new Set(
    document.data.books
      .filter(book => map == null || shouldImport(map, "books", book.id))
      .map(book => book.id)
  );
  for (const attachment of document.data.attachments) {
    const bookId = attachment.path.split("/")[1];
    if (map != null && !importedBookIds.has(bookId)) continue;
    await materializeCoverAttachment(attachment);
  }
}

async function applyInsideTransaction(
  db: SQLiteDatabase,
  document: MyLifeExportDocument,
  mode: "merge" | "replace",
  preview: ImportPreview
): Promise<ImportApplyResult> {
  const map = mode === "merge" ? decisionMap(preview.decisions) : null;
  await db.execAsync("PRAGMA foreign_keys = ON;");
  await db.withTransactionAsync(async () => {
    if (mode === "replace") await clearPortableDomain(db);
    await insertPortableRows(db, document, map);
  });
  await writeAttachmentsForImport(document, map);
  return {
    mode,
    imported: preview.counts.wouldImport,
    skipped: preview.counts.wouldSkip,
    rejected: preview.counts.wouldReject,
    decisions: preview.decisions
  };
}

export async function applyExportImport(
  db: SQLiteDatabase,
  document: MyLifeExportDocument,
  mode: "merge" | "replace"
): Promise<ImportApplyResult> {
  return tryWithBackupLock(async () => {
    const preview = await previewImport(db, document, mode);
    if (preview.counts.wouldReject > 0 && mode === "merge") {
      // Still allow apply: rejected rows are simply not inserted.
    }
    try {
      const result = await applyInsideTransaction(db, document, mode, preview);
      await syncRoutineNotifications(db).catch(error => {
        console.warn("[MyLife] Post-import notification sync failed:", error);
      });
      await syncTodayWidget(db).catch(error => {
        console.warn("[MyLife] Post-import widget sync failed:", error);
      });
      return result;
    } catch (error) {
      throw new Error(
        `Import failed and was rolled back: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  });
}
