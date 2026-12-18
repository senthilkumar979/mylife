import { Platform } from "react-native";
import * as SQLite from "expo-sqlite";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { migrateDbIfNeeded } from "../database/migrations";
import { runDailyBackupIfDue } from "./dailyBackupService";

const TASK_NAME = "mylife-daily-encrypted-backup";
const DATABASE_NAME = "mylife.db";

// Task definitions must be registered at module scope so iOS can load them
// when it launches the app process for a background execution window.
TaskManager.defineTask(TASK_NAME, async () => {
  if (Platform.OS !== "ios") return BackgroundTask.BackgroundTaskResult.Success;

  let db: SQLite.SQLiteDatabase | null = null;
  try {
    db = await SQLite.openDatabaseAsync(DATABASE_NAME);
    await migrateDbIfNeeded(db);
    await runDailyBackupIfDue(db);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.warn("[MyLife] Background daily backup failed:", error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  } finally {
    if (db) await db.closeAsync().catch(() => undefined);
  }
});

export async function registerDailyBackupTask(): Promise<void> {
  if (Platform.OS !== "ios") return;
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
  const isRegistered = await TaskManager.isTaskRegisteredAsync(TASK_NAME);
  if (!isRegistered) {
    await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: 24 * 60 });
  }
}
