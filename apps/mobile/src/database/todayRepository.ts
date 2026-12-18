import type { SQLiteDatabase } from "expo-sqlite";
import { afterWidgetSourceChange } from "../widgets/syncTodayWidget";
import { createQuickTask, type QuickTask } from "./repository";

function localDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export type DailyReflection = {
  local_date: string;
  went_well: string;
  improve: string;
  learned: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export async function getDailyReflection(db: SQLiteDatabase, date = localDate()): Promise<DailyReflection | null> {
  return db.getFirstAsync<DailyReflection>("SELECT * FROM daily_reflections WHERE local_date = ?", date);
}

export async function upsertDailyReflection(
  db: SQLiteDatabase,
  input: { wentWell: string; improve: string; learned: string; notes: string },
  date = localDate()
): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO daily_reflections (local_date, went_well, improve, learned, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(local_date) DO UPDATE SET
       went_well = excluded.went_well,
       improve = excluded.improve,
       learned = excluded.learned,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
    date,
    input.wentWell.trim(),
    input.improve.trim(),
    input.learned.trim(),
    input.notes.trim(),
    now,
    now
  );
}

export async function listTodayPriorities(db: SQLiteDatabase, date = localDate()): Promise<QuickTask[]> {
  return db.getAllAsync<QuickTask>(
    `SELECT t.*
     FROM today_priorities p
     INNER JOIN quick_tasks t ON t.id = p.task_id
     WHERE p.local_date = ?
     ORDER BY p.sort_order ASC, t.created_at DESC`,
    date
  );
}

export async function setTodayPriority(db: SQLiteDatabase, taskId: string, date = localDate()): Promise<void> {
  const existing = await db.getFirstAsync<{ task_id: string }>(
    "SELECT task_id FROM today_priorities WHERE task_id = ? AND local_date = ?",
    taskId,
    date
  );
  if (existing) return;
  const max = await db.getFirstAsync<{ value: number }>(
    "SELECT COALESCE(MAX(sort_order), -1) AS value FROM today_priorities WHERE local_date = ?",
    date
  );
  await db.runAsync(
    "INSERT INTO today_priorities (task_id, local_date, sort_order, created_at) VALUES (?, ?, ?, ?)",
    taskId,
    date,
    (max?.value ?? -1) + 1,
    new Date().toISOString()
  );
}

export async function clearTodayPriority(db: SQLiteDatabase, taskId: string): Promise<void> {
  await db.runAsync("DELETE FROM today_priorities WHERE task_id = ?", taskId);
}

export async function getTodaySummary(db: SQLiteDatabase, date = localDate()): Promise<{
  tasksCompleted: number;
  prioritiesTotal: number;
  prioritiesDone: number;
  readingPages: number;
  hasReflection: boolean;
}> {
  const weekAgo = (() => {
    const value = new Date();
    value.setDate(value.getDate() - 6);
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  })();
  const tasksCompleted =
    (
      await db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) AS count FROM quick_tasks
         WHERE is_completed = 1 AND substr(completed_at, 1, 10) = ?`,
        date
      )
    )?.count ?? 0;
  const priorities = await listTodayPriorities(db, date);
  const readingPages =
    (
      await db.getFirstAsync<{ pages: number }>(
        `SELECT COALESCE(SUM(pages_read), 0) AS pages FROM reading_sessions
         WHERE session_date BETWEEN ? AND ?`,
        weekAgo,
        date
      )
    )?.pages ?? 0;
  const reflection = await getDailyReflection(db, date);
  return {
    tasksCompleted,
    prioritiesTotal: priorities.length,
    prioritiesDone: priorities.filter(task => task.is_completed === 1).length,
    readingPages,
    hasReflection: Boolean(reflection)
  };
}

export async function markRoutineDay(
  db: SQLiteDatabase,
  routineId: string,
  mark: "rest" | "skipped",
  date = localDate(),
  note?: string
): Promise<void> {
  await db.runAsync(
    `INSERT INTO routine_day_marks (routine_id, local_date, mark, note, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(routine_id, local_date) DO UPDATE SET mark = excluded.mark, note = excluded.note`,
    routineId,
    date,
    mark,
    note?.trim() || null,
    new Date().toISOString()
  );
  afterWidgetSourceChange(db);
}

export async function listRoutineDayMarks(
  db: SQLiteDatabase,
  routineId: string,
  limit = 31
): Promise<{ local_date: string; mark: "rest" | "skipped"; note: string | null }[]> {
  return db.getAllAsync(
    `SELECT local_date, mark, note FROM routine_day_marks
     WHERE routine_id = ?
     ORDER BY local_date DESC
     LIMIT ?`,
    routineId,
    limit
  );
}

export async function convertCaptureToTask(db: SQLiteDatabase, captureId: string): Promise<QuickTask> {
  const capture = await db.getFirstAsync<{ id: string; content: string; converted_task_id: string | null; converted_kind: string | null }>(
    "SELECT id, content, converted_task_id, converted_kind FROM quick_captures WHERE id = ?",
    captureId
  );
  if (!capture) throw new Error("Capture not found.");
  if (capture.converted_task_id || capture.converted_kind) throw new Error("Capture was already converted.");
  const task = await createQuickTask(db, { title: capture.content.slice(0, 160), dueDate: localDate() });
  await db.runAsync(
    `UPDATE quick_captures
     SET converted_task_id = ?, converted_kind = 'task', status = 'processed'
     WHERE id = ?`,
    task.id,
    captureId
  );
  afterWidgetSourceChange(db);
  return task;
}

export async function convertCaptureAsKind(
  db: SQLiteDatabase,
  captureId: string,
  kind: "note" | "readingIdea"
): Promise<void> {
  const capture = await db.getFirstAsync<{ id: string; converted_task_id: string | null; converted_kind: string | null }>(
    "SELECT id, converted_task_id, converted_kind FROM quick_captures WHERE id = ?",
    captureId
  );
  if (!capture) throw new Error("Capture not found.");
  if (capture.converted_task_id || capture.converted_kind) throw new Error("Capture was already converted.");
  await db.runAsync(
    `UPDATE quick_captures
     SET converted_kind = ?, status = 'processed'
     WHERE id = ?`,
    kind,
    captureId
  );
  afterWidgetSourceChange(db);
}

export async function getTodayPulse(db: SQLiteDatabase, date = localDate()): Promise<{
  overdueTasks: number;
  openTodayTasks: number;
  readingPagesWeek: number;
  nextReminder: string | null;
}> {
  const now = new Date();
  const weekdayBit = 1 << now.getDay();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const weekAgo = (() => {
    const value = new Date();
    value.setDate(value.getDate() - 6);
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  })();
  const [overdue, openToday, reading, reminder] = await Promise.all([
    db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM quick_tasks
       WHERE is_completed = 0 AND due_date IS NOT NULL AND due_date < ?`,
      date
    ),
    db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM quick_tasks
       WHERE is_completed = 0 AND (due_date IS NULL OR due_date = ?)`,
      date
    ),
    db.getFirstAsync<{ pages: number }>(
      `SELECT COALESCE(SUM(pages_read), 0) AS pages FROM reading_sessions
       WHERE session_date BETWEEN ? AND ?`,
      weekAgo,
      date
    ),
    db.getFirstAsync<{ local_time: string; name: string }>(
      `SELECT s.local_time, r.name
       FROM routine_schedules s
       INNER JOIN routines r ON r.id = s.routine_id
       WHERE r.is_active = 1
         AND (r.start_date IS NULL OR r.start_date <= ?)
         AND (r.end_date IS NULL OR r.end_date >= ?)
         AND (s.weekdays_mask & ?) != 0
         AND s.local_time >= ?
       ORDER BY s.local_time ASC
       LIMIT 1`,
      date,
      date,
      weekdayBit,
      currentTime
    )
  ]);
  return {
    overdueTasks: overdue?.count ?? 0,
    openTodayTasks: openToday?.count ?? 0,
    readingPagesWeek: reading?.pages ?? 0,
    nextReminder: reminder ? `${reminder.local_time} · ${reminder.name}` : null
  };
}

export async function listRoutineCompletionDates(
  db: SQLiteDatabase,
  routineId: string,
  days = 14
): Promise<string[]> {
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const rows = await db.getAllAsync<{ local_date: string }>(
    `SELECT DISTINCT local_date FROM routine_completions
     WHERE routine_id = ? AND local_date >= ?
     ORDER BY local_date ASC`,
    routineId,
    startDate
  );
  return rows.map(row => row.local_date);
}

export async function getRoutineAdherence(
  db: SQLiteDatabase,
  routineId: string,
  days = 14
): Promise<{ completedDays: number; restDays: number; skippedDays: number; windowDays: number }> {
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const [completed, marks] = await Promise.all([
    db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(DISTINCT local_date) AS count FROM routine_completions
       WHERE routine_id = ? AND local_date >= ?`,
      routineId,
      startDate
    ),
    db.getAllAsync<{ mark: "rest" | "skipped" }>(
      `SELECT mark FROM routine_day_marks
       WHERE routine_id = ? AND local_date >= ?`,
      routineId,
      startDate
    )
  ]);
  return {
    completedDays: completed?.count ?? 0,
    restDays: marks.filter(item => item.mark === "rest").length,
    skippedDays: marks.filter(item => item.mark === "skipped").length,
    windowDays: days
  };
}
