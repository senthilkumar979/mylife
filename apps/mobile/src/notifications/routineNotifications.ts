import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";
import { listRoutines, listRoutineSchedules } from "../database/repository";

const APP_META_KEY = "routine_notifications_enabled";
const IDENTIFIER_PREFIX = "mylife-routine:";

function notificationIdentifier(scheduleId: string, weekday: number): string {
  return `${IDENTIFIER_PREFIX}${scheduleId}:${weekday}`;
}

export async function syncRoutineNotifications(db: SQLiteDatabase): Promise<void> {
  const preference = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?",
    APP_META_KEY
  );
  if (preference?.value !== "1") return;

  const permission = await Notifications.getPermissionsAsync();
  const allowed = permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed) return;

  const routines = await listRoutines(db);
  const desired = new Map<string, { title: string; weekday: number; hour: number; minute: number }>();

  for (const routine of routines) {
    const schedules = await listRoutineSchedules(db, routine.id);
    for (const schedule of schedules) {
      const [hour, minute] = schedule.local_time.split(":").map(Number);
      for (let weekday = 0; weekday < 7; weekday += 1) {
        if ((schedule.weekdays_mask & (1 << weekday)) === 0) continue;
        desired.set(notificationIdentifier(schedule.id, weekday), {
          title: routine.name,
          weekday: weekday + 1,
          hour,
          minute
        });
      }
    }
  }

  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const existing = new Map(
    pending
      .filter(item => item.identifier.startsWith(IDENTIFIER_PREFIX))
      .map(item => [item.identifier, item])
  );

  for (const [identifier, schedule] of desired) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: schedule.title,
        body: "It's time for your routine.",
        sound: true,
        data: { kind: "mylife-routine-reminder" }
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
        weekday: schedule.weekday,
        hour: schedule.hour,
        minute: schedule.minute,
        repeats: true
      }
    });
    existing.delete(identifier);
  }

  for (const identifier of existing.keys()) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  }
}

export async function enableRoutineNotifications(db: SQLiteDatabase): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted
    ? current
    : await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true }
      });
  const allowed = permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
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
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const identifiers = pending
    .filter(item => item.identifier.startsWith(IDENTIFIER_PREFIX))
    .map(item => item.identifier);
  for (const identifier of identifiers) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  }
}

export async function areRoutineNotificationsEnabled(db: SQLiteDatabase): Promise<boolean> {
  const preference = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = ?",
    APP_META_KEY
  );
  return preference?.value === "1";
}
