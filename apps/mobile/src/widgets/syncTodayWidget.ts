import type { SQLiteDatabase } from "expo-sqlite";
import { captureWidget } from "./registerCaptureWidget";
import { routineWidget } from "./registerRoutineWidget";
import { todayWidget } from "./registerTodayWidget";
import {
  buildWidgetSnapshotsFromRows,
  nextLocalMidnightTimestamp,
  type WidgetSnapshots
} from "./widgetSnapshot";

export type { TodayWidgetProps as TodayWidgetSnapshot } from "./widgetSnapshot";

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Builds compact widget snapshots from SQLite without writing the App Group. */
export async function buildWidgetSnapshots(db: SQLiteDatabase): Promise<WidgetSnapshots> {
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

  return buildWidgetSnapshotsFromRows({
    routinesCompleted: routineProgress?.completed ?? 0,
    routinesTotal: routineProgress?.total ?? 0,
    inboxCount: captureCount?.count ?? 0,
    nextReminder: reminder ?? null,
    routineRows,
    latestCapture: latestCapture?.content ?? null
  });
}

/**
 * Builds compact widget snapshots from the on-device SQLite source of truth.
 * WidgetKit receives snapshots only; the extension never queries SQLite.
 * A second timeline entry at local midnight asks WidgetKit to reload for the next day
 * (timing is not guaranteed).
 */
export async function syncTodayWidget(db: SQLiteDatabase): Promise<void> {
  const snapshots = await buildWidgetSnapshots(db);
  routineWidget.setConfigurationParameterEnum("routineId", snapshots.routineOptions);

  const now = new Date();
  const midnight = new Date(nextLocalMidnightTimestamp(now));
  todayWidget.updateTimeline([
    { date: now, props: snapshots.today },
    { date: midnight, props: snapshots.today }
  ]);
  routineWidget.updateTimeline([
    { date: now, props: snapshots.routine },
    { date: midnight, props: snapshots.routine }
  ]);
  captureWidget.updateTimeline([
    { date: now, props: snapshots.capture },
    { date: midnight, props: snapshots.capture }
  ]);
}

/** Fire-and-forget sync after repository mutations that feed widgets. */
export function afterWidgetSourceChange(db: SQLiteDatabase): void {
  void syncTodayWidget(db).catch(error => {
    console.warn("[MyLife] Unable to refresh widgets after data change:", error);
  });
}
