import type { SQLiteDatabase } from "expo-sqlite";
import { captureWidget } from "./registerCaptureWidget";
import { routineWidget } from "./registerRoutineWidget";
import { todayWidget } from "./registerTodayWidget";

export type TodayWidgetSnapshot = {
  routinesCompleted: number;
  routinesTotal: number;
  routineHighlights: string;
  captureInboxCount: number;
  nextReminder: string;
};

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Builds compact widget snapshots from the on-device SQLite source of truth.
 * WidgetKit receives snapshots only; the extension never queries SQLite.
 */
export async function syncTodayWidget(db: SQLiteDatabase): Promise<void> {
  const now = new Date();
  const today = localDateKey(now);
  const weekdayBit = 1 << now.getDay();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const [routineProgress, captureCount, reminder, routineRows, latestCapture] = await Promise.all([
    db.getFirstAsync<{ completed: number; total: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN COALESCE(c.completion_count, 0) >= r.daily_target THEN 1 ELSE 0 END), 0) AS completed,
         COUNT(*) AS total
       FROM routines r
       LEFT JOIN (
         SELECT routine_id, COUNT(*) AS completion_count
         FROM routine_completions
         WHERE local_date = ?
         GROUP BY routine_id
       ) c ON c.routine_id = r.id
       WHERE r.is_active = 1
         AND (r.start_date IS NULL OR r.start_date <= ?)
         AND (r.end_date IS NULL OR r.end_date >= ?)`,
      today, today, today
    ),
    db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM quick_captures WHERE status = 'inbox'"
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
      today, today, weekdayBit, currentTime
    ),
    db.getAllAsync<{ id: string; name: string; completed: number; target: number }>(
      `SELECT
         r.id,
         r.name,
         COALESCE(c.completion_count, 0) AS completed,
         r.daily_target AS target
       FROM routines r
       LEFT JOIN (
         SELECT routine_id, COUNT(*) AS completion_count
         FROM routine_completions
         WHERE local_date = ?
         GROUP BY routine_id
       ) c ON c.routine_id = r.id
       WHERE r.is_active = 1
         AND (r.start_date IS NULL OR r.start_date <= ?)
         AND (r.end_date IS NULL OR r.end_date >= ?)
       ORDER BY
         CASE WHEN COALESCE(c.completion_count, 0) >= r.daily_target THEN 1 ELSE 0 END,
         r.name COLLATE NOCASE ASC`,
      today, today, today
    ),
    db.getFirstAsync<{ content: string }>(
      `SELECT content
       FROM quick_captures
       WHERE status = 'inbox'
       ORDER BY captured_at DESC
       LIMIT 1`
    )
  ]);

  const routineItems = routineRows.map(routine => ({
    id: routine.id,
    name: routine.name.replace(/\\s+/g, " ").trim(),
    completed: Math.min(routine.completed, routine.target),
    target: routine.target
  }));
  const routineHighlights = routineItems.length > 0
    ? routineItems.slice(0, 6).map(routine => `${routine.name} · ${routine.completed}/${routine.target}`).join("\\n")
    : "No active routines yet";

  const routineOptions = [
    { name: "All routines", value: "all" },
    ...routineItems.map(routine => ({ name: routine.name, value: routine.id }))
  ];
  routineWidget.setConfigurationParameterEnum("routineId", routineOptions);

  const completed = routineProgress?.completed ?? 0;
  const total = routineProgress?.total ?? 0;
  const inboxCount = captureCount?.count ?? 0;
  const latestCaptureText = latestCapture?.content.replace(/\\s+/g, " ").trim() ?? "";
  const latestCapturePreview = latestCaptureText.length > 100
    ? `${latestCaptureText.slice(0, 97)}…`
    : latestCaptureText;

  await Promise.all([
    todayWidget.updateSnapshot({
      routinesCompleted: completed,
      routinesTotal: total,
      routineHighlights,
      captureInboxCount: inboxCount,
      nextReminder: reminder
        ? `${reminder.local_time} · ${reminder.name}`
        : "No more reminders today"
    }),
    routineWidget.updateSnapshot({
      completed,
      total,
      highlights: routineHighlights,
      routineItems: JSON.stringify(routineItems)
    }),
    captureWidget.updateSnapshot({
      inboxCount,
      latestCapture: latestCapturePreview
    })
  ]);
}
