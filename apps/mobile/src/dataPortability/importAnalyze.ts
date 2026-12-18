import type { SQLiteDatabase } from "expo-sqlite";
import type {
  ExportData,
  ImportItemDecision,
  ImportPreview,
  MyLifeExportDocument
} from "./types";

async function existingIds(db: SQLiteDatabase, sql: string): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ id: string }>(sql);
  return new Set(rows.map(row => row.id));
}

function countDecisions(decisions: ImportItemDecision[]): ImportPreview["counts"] {
  return {
    wouldImport: decisions.filter(item => item.action === "import").length,
    wouldSkip: decisions.filter(item => item.action === "skip").length,
    wouldReject: decisions.filter(item => item.action === "reject").length
  };
}

function decide(
  collection: keyof ExportData,
  id: string,
  exists: boolean,
  rejectReason?: string
): ImportItemDecision {
  if (rejectReason) return { collection, id, action: "reject", reason: rejectReason };
  if (exists) return { collection, id, action: "skip", reason: "ID already exists on device" };
  return { collection, id, action: "import" };
}

/** Dry-run merge decisions against the live database. Replace mode treats all as import. */
export async function previewImport(
  db: SQLiteDatabase,
  document: MyLifeExportDocument,
  mode: "merge" | "replace"
): Promise<ImportPreview> {
  if (mode === "replace") {
    const decisions: ImportItemDecision[] = [];
    const data = document.data;
    const pushAll = (collection: keyof ExportData, ids: string[]) => {
      for (const id of ids) decisions.push({ collection, id, action: "import" });
    };
    pushAll("routines", data.routines.map(item => item.id));
    pushAll("routineSchedules", data.routineSchedules.map(item => item.id));
    pushAll("routineCompletions", data.routineCompletions.map(item => item.id));
    pushAll("routineDayMarks", data.routineDayMarks.map(item => `${item.routineId}:${item.localDate}`));
    pushAll("books", data.books.map(item => item.id));
    pushAll("readingSessions", data.readingSessions.map(item => item.id));
    pushAll("bookJournalEntries", data.bookJournalEntries.map(item => item.id));
    pushAll("quickCaptures", data.quickCaptures.map(item => item.id));
    pushAll("expenseCategories", data.expenseCategories.map(item => item.id));
    pushAll("expenseTransactions", data.expenseTransactions.map(item => item.id));
    pushAll("budgets", data.budgets.map(item => item.id));
    pushAll("quickTasks", data.quickTasks.map(item => item.id));
    pushAll("todayPriorities", data.todayPriorities.map(item => item.taskId));
    pushAll("wisdomEntries", data.wisdomEntries.map(item => item.id));
    pushAll("personalMilestones", data.personalMilestones.map(item => item.id));
    pushAll("dailyReflections", data.dailyReflections.map(item => item.localDate));
    pushAll("attachments", data.attachments.map(item => item.path));
    for (const key of Object.keys(data.preferences)) {
      decisions.push({ collection: "preferences", id: key, action: "import" });
    }
    return { decisions, counts: countDecisions(decisions) };
  }

  const [
    routines,
    schedules,
    completions,
    books,
    sessions,
    journals,
    captures,
    categories,
    transactions,
    budgets,
    tasks,
    wisdom,
    milestones
  ] = await Promise.all([
    existingIds(db, "SELECT id FROM routines"),
    existingIds(db, "SELECT id FROM routine_schedules"),
    existingIds(db, "SELECT id FROM routine_completions"),
    existingIds(db, "SELECT id FROM books"),
    existingIds(db, "SELECT id FROM reading_sessions"),
    existingIds(db, "SELECT id FROM book_journal_entries"),
    existingIds(db, "SELECT id FROM quick_captures"),
    existingIds(db, "SELECT id FROM expense_categories"),
    existingIds(db, "SELECT id FROM expense_transactions"),
    existingIds(db, "SELECT id FROM expense_budgets"),
    existingIds(db, "SELECT id FROM quick_tasks"),
    existingIds(db, "SELECT id FROM wisdom_items"),
    existingIds(db, "SELECT id FROM personal_milestones")
  ]);

  const markRows = await db.getAllAsync<{ id: string }>(
    "SELECT routine_id || ':' || local_date AS id FROM routine_day_marks"
  );
  const marks = new Set(markRows.map(row => row.id));
  const priorityRows = await db.getAllAsync<{ id: string }>("SELECT task_id AS id FROM today_priorities");
  const priorities = new Set(priorityRows.map(row => row.id));
  const reflectionRows = await db.getAllAsync<{ id: string }>("SELECT local_date AS id FROM daily_reflections");
  const reflections = new Set(reflectionRows.map(row => row.id));

  const deviceRoutines = new Set(routines);
  const deviceBooks = new Set(books);
  const deviceTasks = new Set(tasks);
  const deviceCategories = new Set(categories);
  const fileRoutines = new Set(document.data.routines.map(item => item.id));
  const fileBooks = new Set(document.data.books.map(item => item.id));
  const fileTasks = new Set(document.data.quickTasks.map(item => item.id));
  const fileCategories = new Set(document.data.expenseCategories.map(item => item.id));

  const decisions: ImportItemDecision[] = [];
  const data = document.data;

  for (const item of data.routines) {
    decisions.push(decide("routines", item.id, routines.has(item.id)));
  }
  for (const item of data.routineSchedules) {
    const parentOk = fileRoutines.has(item.routineId) || deviceRoutines.has(item.routineId);
    decisions.push(decide(
      "routineSchedules",
      item.id,
      schedules.has(item.id),
      parentOk ? undefined : "Missing routine relationship"
    ));
  }
  for (const item of data.routineCompletions) {
    const parentOk = fileRoutines.has(item.routineId) || deviceRoutines.has(item.routineId);
    decisions.push(decide(
      "routineCompletions",
      item.id,
      completions.has(item.id),
      parentOk ? undefined : "Missing routine relationship"
    ));
  }
  for (const item of data.routineDayMarks) {
    const id = `${item.routineId}:${item.localDate}`;
    const parentOk = fileRoutines.has(item.routineId) || deviceRoutines.has(item.routineId);
    decisions.push(decide("routineDayMarks", id, marks.has(id), parentOk ? undefined : "Missing routine relationship"));
  }
  for (const item of data.books) {
    decisions.push(decide("books", item.id, books.has(item.id)));
  }
  for (const item of data.readingSessions) {
    const parentOk = fileBooks.has(item.bookId) || deviceBooks.has(item.bookId);
    decisions.push(decide(
      "readingSessions",
      item.id,
      sessions.has(item.id),
      parentOk ? undefined : "Missing book relationship"
    ));
  }
  for (const item of data.bookJournalEntries) {
    const parentOk = fileBooks.has(item.bookId) || deviceBooks.has(item.bookId);
    decisions.push(decide(
      "bookJournalEntries",
      item.id,
      journals.has(item.id),
      parentOk ? undefined : "Missing book relationship"
    ));
  }
  for (const item of data.expenseCategories) {
    decisions.push(decide("expenseCategories", item.id, categories.has(item.id)));
  }
  for (const item of data.expenseTransactions) {
    const parentOk = !item.categoryId || fileCategories.has(item.categoryId) || deviceCategories.has(item.categoryId);
    decisions.push(decide(
      "expenseTransactions",
      item.id,
      transactions.has(item.id),
      parentOk ? undefined : "Missing category relationship"
    ));
  }
  for (const item of data.budgets) {
    const parentOk = fileCategories.has(item.categoryId) || deviceCategories.has(item.categoryId);
    decisions.push(decide(
      "budgets",
      item.id,
      budgets.has(item.id),
      parentOk ? undefined : "Missing category relationship"
    ));
  }
  for (const item of data.quickTasks) {
    decisions.push(decide("quickTasks", item.id, tasks.has(item.id)));
  }
  for (const item of data.todayPriorities) {
    const parentOk = fileTasks.has(item.taskId) || deviceTasks.has(item.taskId);
    decisions.push(decide(
      "todayPriorities",
      item.taskId,
      priorities.has(item.taskId),
      parentOk ? undefined : "Missing task relationship"
    ));
  }
  for (const item of data.quickCaptures) {
    const parentOk = !item.convertedTaskId || fileTasks.has(item.convertedTaskId) || deviceTasks.has(item.convertedTaskId);
    decisions.push(decide(
      "quickCaptures",
      item.id,
      captures.has(item.id),
      parentOk ? undefined : "Missing task relationship"
    ));
  }
  for (const item of data.wisdomEntries) {
    const parentOk = !item.bookId || fileBooks.has(item.bookId) || deviceBooks.has(item.bookId);
    decisions.push(decide(
      "wisdomEntries",
      item.id,
      wisdom.has(item.id),
      parentOk ? undefined : "Missing book relationship"
    ));
  }
  for (const item of data.personalMilestones) {
    decisions.push(decide("personalMilestones", item.id, milestones.has(item.id)));
  }
  for (const item of data.dailyReflections) {
    decisions.push(decide("dailyReflections", item.localDate, reflections.has(item.localDate)));
  }
  for (const item of data.attachments) {
    decisions.push({ collection: "attachments", id: item.path, action: "import" });
  }
  for (const key of Object.keys(data.preferences)) {
    const row = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = ?",
      key
    );
    decisions.push(decide("preferences", key, Boolean(row)));
  }

  return { decisions, counts: countDecisions(decisions) };
}
