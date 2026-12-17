import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";
import { listRoutines, listRoutineSchedules } from "../database/repository";

const APP_META_KEY = "routine_notifications_enabled";
const QUIET_ENABLED_KEY = "routine_quiet_hours_enabled";
const QUIET_START_KEY = "routine_quiet_hours_start";
const QUIET_END_KEY = "routine_quiet_hours_end";
const IDENTIFIER_PREFIX = "mylife-routine:";

export type QuietHours = { enabled: boolean; start: string; end: string };

function notificationIdentifier(scheduleId: string, weekday: number): string {
  return `${IDENTIFIER_PREFIX}${scheduleId}:${weekday}`;
}

function parseTime(value: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error("Quiet hours must use 24-hour HH:mm format.");
  }
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function isWithinQuietHours(time: string, quiet: QuietHours): boolean {
  if (!quiet.enabled) return false;
  const current = parseTime(time);
  const start = parseTime(quiet.start);
  const end = parseTime(quiet.end);
  if (start === end) throw new Error("Quiet hours start and end cannot be the same.");
  return start < end ? current >= start && current < end : current >= start || current < end;
}

export async function getQuietHours(db: SQLiteDatabase): Promise<QuietHours> {
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM app_meta WHERE key IN (?, ?, ?)",
    QUIET_ENABLED_KEY, QUIET_START_KEY, QUIET_END_KEY
  );
  const values = Object.fromEntries(rows.map(row => [row.key, row.value]));
  return {
    enabled: values[QUIET_ENABLED_KEY] === "1",
    start: values[QUIET_START_KEY] ?? "22:00",
    end: values[QUIET_END_KEY] ?? "07:00"
  };
}

export async function saveQuietHours(db: SQLiteDatabase, quiet: QuietHours): Promise<void> {
  const start = parseTime(quiet.start);
  const end = parseTime(quiet.end);
  if (quiet.enabled && start === end) throw new Error("Quiet hours start and end cannot be the same.");
  await db.withTransactionAsync(async () => {
    const entries = [
      [QUIET_ENABLED_KEY, quiet.enabled ? "1" : "0"],
      [QUIET_START_KEY, quiet.start],
      [QUIET_END_KEY, quiet.end]
    ] as const;
    for (const [key, value] of entries) {
      await db.runAsync(
        "INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        key, value
      );
    }
  });
}

export async function syncRoutineNotifications(db: SQLiteDatabase): Promise<void> {
  const preference = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?", APP_META_KEY
  );
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const existing = new Map(
    pending.filter(item => item.identifier.startsWith(IDENTIFIER_PREFIX))
      .map(item => [item.identifier, item])
  );
  if (preference?.value !== "1") {
    for (const identifier of existing.keys()) await Notifications.cancelScheduledNotificationAsync(identifier);
    return;
  }

  const permission = await Notifications.getPermissionsAsync();
  const allowed = permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed) {
    for (const identifier of existing.keys()) await Notifications.cancelScheduledNotificationAsync(identifier);
    return;
  }

  const quiet = await getQuietHours(db);
  const routines = await listRoutines(db);
  const desired = new Map<string, { title: string; weekday: number; hour: number; minute: number }>();
  for (const routine of routines) {
    const schedules = await listRoutineSchedules(db, routine.id);
    for (const schedule of schedules) {
      if (isWithinQuietHours(schedule.local_time, quiet)) continue;
      const [hour, minute] = schedule.local_time.split(":").map(Number);
      for (let weekday = 0; weekday < 7; weekday += 1) {
        if ((schedule.weekdays_mask & (1 << weekday)) === 0) continue;
        desired.set(notificationIdentifier(schedule.id, weekday), {
          title: routine.name, weekday: weekday + 1, hour, minute
        });
      }
    }
  }

  for (const [identifier, schedule] of desired) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: schedule.title, body: "It's time for your routine.", sound: true, data: { kind: "mylife-routine-reminder" } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
        weekday: schedule.weekday, hour: schedule.hour, minute: schedule.minute, repeats: true
      }
    });
    existing.delete(identifier);
  }
  for (const identifier of existing.keys()) await Notifications.cancelScheduledNotificationAsync(identifier);
}

export async function enableRoutineNotifications(db: SQLiteDatabase): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true }
  });
  const allowed = permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed) return false;
  await db.runAsync(
    "INSERT INTO app_meta (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'",
    APP_META_KEY
  );
  await syncRoutineNotifications(db);
  return true;
}

export async function disableRoutineNotifications(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    "INSERT INTO app_meta (key, value) VALUES (?, '0') ON CONFLICT(key) DO UPDATE SET value = '0'",
    APP_META_KEY
  );
  await syncRoutineNotifications(db);
}

export async function areRoutineNotificationsEnabled(db: SQLiteDatabase): Promise<boolean> {
  const preference = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?", APP_META_KEY
  );
  return preference?.value === "1";
}
