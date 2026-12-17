import type { SQLiteDatabase } from "expo-sqlite";

export type QuickCaptureType = "idea" | "thought" | "quote" | "task" | "bookNote";
export type QuickCaptureStatus = "inbox" | "processed" | "archived";

export type QuickCapture = {
  id: string;
  content: string;
  type: QuickCaptureType;
  captured_at: string;
  status: QuickCaptureStatus;
};

export type RoutineInput = {
  name: string;
  description?: string | null;
  category?: string | null;
  dailyTarget?: number;
  startDate?: string | null;
  endDate?: string | null;
};

export type Routine = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  daily_target: number;
  is_active: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
};

export type RoutineScheduleInput = {
  localTime: string;
  weekdays: number[];
};

export type RoutineSchedule = {
  id: string;
  routine_id: string;
  local_time: string;
  weekdays_mask: number;
  created_at: string;
};

export type RoutineCompletion = {
  id: string;
  routine_id: string;
  local_date: string;
  completed_at: string;
  note: string | null;
  created_at: string;
};

async function createId(db: SQLiteDatabase): Promise<string> {
  const result = await db.getFirstAsync<{ id: string }>(
    "SELECT lower(hex(randomblob(16))) AS id"
  );
  if (!result?.id) throw new Error("Unable to generate a record identifier.");
  return result.id;
}

export async function createQuickCapture(
  db: SQLiteDatabase,
  content: string,
  type: QuickCaptureType = "thought"
): Promise<QuickCapture> {
  const trimmedContent = content.trim();
  if (!trimmedContent) throw new Error("Capture content cannot be empty.");

  const capture: QuickCapture = {
    id: await createId(db),
    content: trimmedContent,
    type,
    captured_at: new Date().toISOString(),
    status: "inbox"
  };

  await db.runAsync(
    `INSERT INTO quick_captures
      (id, content, type, captured_at, status)
     VALUES (?, ?, ?, ?, ?)`,
    capture.id, capture.content, capture.type, capture.captured_at, capture.status
  );
  return capture;
}

export async function listQuickCaptures(
  db: SQLiteDatabase,
  status: QuickCaptureStatus = "inbox"
): Promise<QuickCapture[]> {
  return db.getAllAsync<QuickCapture>(
    `SELECT id, content, type, captured_at, status
     FROM quick_captures
     WHERE status = ?
     ORDER BY captured_at DESC
     LIMIT 100`,
    status
  );
}

export async function updateQuickCaptureStatus(
  db: SQLiteDatabase,
  id: string,
  status: QuickCaptureStatus
): Promise<void> {
  await db.runAsync("UPDATE quick_captures SET status = ? WHERE id = ?", status, id);
}

function validateLocalDate(value: string | null | undefined, field: string): void {
  if (value == null) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${field} must use YYYY-MM-DD format.`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${field} must be a real calendar date.`);
  }
}

export async function createRoutine(
  db: SQLiteDatabase,
  input: RoutineInput
): Promise<Routine> {
  const name = input.name.trim();
  if (!name) throw new Error("Routine name cannot be empty.");
  const dailyTarget = input.dailyTarget ?? 1;
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 100) {
    throw new Error("Daily target must be an integer between 1 and 100.");
  }
  validateLocalDate(input.startDate, "Start date");
  validateLocalDate(input.endDate, "End date");
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    throw new Error("End date cannot be before start date.");
  }

  const now = new Date().toISOString();
  const routine: Routine = {
    id: await createId(db),
    name,
    description: input.description?.trim() || null,
    category: input.category?.trim() || null,
    daily_target: dailyTarget,
    is_active: 1,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
    created_at: now,
    updated_at: now
  };

  await db.runAsync(
    `INSERT INTO routines
      (id, name, description, category, daily_target, is_active, start_date, end_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    routine.id, routine.name, routine.description, routine.category,
    routine.daily_target, routine.start_date, routine.end_date, now, now
  );
  return routine;
}

export async function listRoutines(
  db: SQLiteDatabase,
  includeInactive = false
): Promise<Routine[]> {
  return db.getAllAsync<Routine>(
    `SELECT * FROM routines
     ${includeInactive ? "" : "WHERE is_active = 1"}
     ORDER BY name COLLATE NOCASE ASC`
  );
}

export async function setRoutineActive(
  db: SQLiteDatabase,
  id: string,
  isActive: boolean
): Promise<void> {
  await db.runAsync(
    "UPDATE routines SET is_active = ?, updated_at = ? WHERE id = ?",
    isActive ? 1 : 0, new Date().toISOString(), id
  );
}

function weekdaysToMask(weekdays: number[]): number {
  if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error("Select at least one valid weekday (0 = Sunday, 6 = Saturday).");
  }
  return [...new Set(weekdays)].reduce((mask, day) => mask | (1 << day), 0);
}

export async function addRoutineSchedule(
  db: SQLiteDatabase,
  routineId: string,
  input: RoutineScheduleInput
): Promise<RoutineSchedule> {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.localTime)) {
    throw new Error("Reminder time must use 24-hour HH:mm format.");
  }
  const id = await createId(db);
  const createdAt = new Date().toISOString();
  const weekdaysMask = weekdaysToMask(input.weekdays);

  await db.runAsync(
    `INSERT INTO routine_schedules
      (id, routine_id, local_time, weekdays_mask, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    id, routineId, input.localTime, weekdaysMask, createdAt
  );

  return {
    id, routine_id: routineId, local_time: input.localTime,
    weekdays_mask: weekdaysMask, created_at: createdAt
  };
}

export async function listRoutineSchedules(
  db: SQLiteDatabase,
  routineId: string
): Promise<RoutineSchedule[]> {
  return db.getAllAsync<RoutineSchedule>(
    "SELECT * FROM routine_schedules WHERE routine_id = ? ORDER BY local_time",
    routineId
  );
}

export async function recordRoutineCompletion(
  db: SQLiteDatabase,
  routineId: string,
  localDate: string,
  note?: string
): Promise<RoutineCompletion> {
  validateLocalDate(localDate, "Completion date");
  const now = new Date().toISOString();
  const completion: RoutineCompletion = {
    id: await createId(db),
    routine_id: routineId,
    local_date: localDate,
    completed_at: now,
    note: note?.trim() || null,
    created_at: now
  };

  await db.runAsync(
    `INSERT INTO routine_completions
      (id, routine_id, local_date, completed_at, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    completion.id, completion.routine_id, completion.local_date,
    completion.completed_at, completion.note, completion.created_at
  );
  return completion;
}

export async function getRoutineDailyProgress(
  db: SQLiteDatabase,
  routineId: string,
  localDate: string
): Promise<{ completed: number; target: number; isComplete: boolean }> {
  validateLocalDate(localDate, "Progress date");
  const [routine, count] = await Promise.all([
    db.getFirstAsync<{ daily_target: number }>(
      "SELECT daily_target FROM routines WHERE id = ?",
      routineId
    ),
    db.getFirstAsync<{ completed: number }>(
      "SELECT COUNT(*) AS completed FROM routine_completions WHERE routine_id = ? AND local_date = ?",
      routineId, localDate
    )
  ]);
  if (!routine) throw new Error("Routine not found.");
  const completed = count?.completed ?? 0;
  return {
    completed,
    target: routine.daily_target,
    isComplete: completed >= routine.daily_target
  };
}

export async function updateRoutine(
  db: SQLiteDatabase,
  id: string,
  input: RoutineInput
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Routine name cannot be empty.");
  const dailyTarget = input.dailyTarget ?? 1;
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 100) {
    throw new Error("Daily target must be an integer between 1 and 100.");
  }
  validateLocalDate(input.startDate, "Start date");
  validateLocalDate(input.endDate, "End date");
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    throw new Error("End date cannot be before start date.");
  }
  await db.runAsync(
    `UPDATE routines
     SET name = ?, description = ?, category = ?, daily_target = ?,
         start_date = ?, end_date = ?, updated_at = ?
     WHERE id = ?`,
    name, input.description?.trim() || null, input.category?.trim() || null,
    dailyTarget, input.startDate ?? null, input.endDate ?? null,
    new Date().toISOString(), id
  );
}


export type RoutineStreakStats = {
  currentStreak: number;
  bestStreak: number;
  lastCompletedDate: string | null;
};

function shiftLocalDate(localDate: string, offset: number): string {
  const [year, month, day] = localDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + offset));
  return date.toISOString().slice(0, 10);
}

export async function getRoutineStreakStats(
  db: SQLiteDatabase,
  routineId: string,
  today: string
): Promise<RoutineStreakStats> {
  validateLocalDate(today, "Streak date");
  const routine = await db.getFirstAsync<{
    daily_target: number;
    start_date: string | null;
    end_date: string | null;
  }>(
    "SELECT daily_target, start_date, end_date FROM routines WHERE id = ?",
    routineId
  );
  if (!routine) throw new Error("Routine not found.");

  const rows = await db.getAllAsync<{ local_date: string; completed: number }>(
    `SELECT local_date, COUNT(*) AS completed
     FROM routine_completions
     WHERE routine_id = ? AND local_date <= ?
     GROUP BY local_date
     ORDER BY local_date ASC`,
    routineId, today
  );
  const eligibleRows = rows.filter(row =>
    (!routine.start_date || row.local_date >= routine.start_date) &&
    (!routine.end_date || row.local_date <= routine.end_date)
  );
  const completedDates = new Set(
    eligibleRows.filter(row => row.completed >= routine.daily_target).map(row => row.local_date)
  );

  let bestStreak = 0;
  let runningStreak = 0;
  let previousDate: string | null = null;
  for (const row of eligibleRows) {
    if (row.completed < routine.daily_target) {
      runningStreak = 0;
      previousDate = row.local_date;
      continue;
    }
    const consecutive = previousDate != null &&
      shiftLocalDate(previousDate, 1) === row.local_date;
    runningStreak = consecutive ? runningStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, runningStreak);
    previousDate = row.local_date;
  }

  const withinRoutineDates =
    (!routine.start_date || today >= routine.start_date) &&
    (!routine.end_date || today <= routine.end_date);
  const anchorDate = completedDates.has(today) ? today : shiftLocalDate(today, -1);
  let currentStreak = 0;
  if (withinRoutineDates && (!routine.end_date || anchorDate <= routine.end_date)) {
    let cursor = anchorDate;
    while (completedDates.has(cursor)) {
      currentStreak += 1;
      cursor = shiftLocalDate(cursor, -1);
    }
  }

  const lastCompletedDate = [...eligibleRows].reverse()
    .find(row => row.completed >= routine.daily_target)?.local_date ?? null;

  return { currentStreak, bestStreak, lastCompletedDate };
}

export async function updateRoutineSchedule(
  db: SQLiteDatabase,
  scheduleId: string,
  input: RoutineScheduleInput
): Promise<void> {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.localTime)) {
    throw new Error("Reminder time must use 24-hour HH:mm format.");
  }
  const weekdaysMask = weekdaysToMask(input.weekdays);
  const result = await db.runAsync(
    "UPDATE routine_schedules SET local_time = ?, weekdays_mask = ? WHERE id = ?",
    input.localTime, weekdaysMask, scheduleId
  );
  if (result.changes === 0) throw new Error("Reminder schedule not found.");
}

export async function deleteRoutineSchedule(
  db: SQLiteDatabase,
  scheduleId: string
): Promise<void> {
  await db.runAsync("DELETE FROM routine_schedules WHERE id = ?", scheduleId);
}
