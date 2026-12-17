import type { SQLiteDatabase } from "expo-sqlite";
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
 * Builds the widget snapshot from the same on-device SQLite database used by
 * the app, then asks Expo Widgets to publish a new WidgetKit timeline entry.
 */
export async function syncTodayWidget(db: SQLiteDatabase): Promise<void> {
  const now = new Date();
  const today = localDateKey(now);
  const weekdayBit = 1 << now.getDay();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const [routineProgress, captureCount, reminder, routineRows] = await Promise.all([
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
    db.getAllAsync<{ name: string; completed: number; target: number }>(
      `SELECT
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
         r.name COLLATE NOCASE ASC
       LIMIT 6`,
      today, today, today
    )
  ]);

  const routineHighlights = routineRows.length > 0
    ? routineRows.map(routine => {
        const name = routine.name.replace(/\s+/g, " ").trim();
        const completed = Math.min(routine.completed, routine.target);
        return `${name} · ${completed}/${routine.target}`;
      }).join("\n")
    : "No active routines yet";

  const snapshot: TodayWidgetSnapshot = {
    routinesCompleted: routineProgress?.completed ?? 0,
    routinesTotal: routineProgress?.total ?? 0,
    routineHighlights,
    captureInboxCount: captureCount?.count ?? 0,
    nextReminder: reminder
      ? `${reminder.local_time} · ${reminder.name}`
      : "No more reminders today"
  };

  await todayWidget.updateSnapshot(snapshot);
}
