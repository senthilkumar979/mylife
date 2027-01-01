import { addDays, todayLocalDate } from "@/lib/dates";
import { portableRecords, portableValue, recordsOfKind } from "@/lib/records/query";
import type { LocalRecord } from "@/lib/local/db";

export function completionsFor(records: LocalRecord[], routineId: string, scope: LocalRecord["scope"]): string[] {
  return portableRecords(records, "routineCompletions")
    .filter(item => item.scope === scope)
    .map(portableValue)
    .filter(item => item.routineId === routineId && typeof item.localDate === "string")
    .map(item => String(item.localDate));
}

export function isRoutineDue(routine: LocalRecord, localDate = todayLocalDate()): boolean {
  if (routine.data.archived === true) return false;
  const recurrence = routine.data.recurrence ?? "daily";
  if (recurrence === "weekly" || recurrence === "custom") {
    const weekdays = Array.isArray(routine.data.weekdays) ? routine.data.weekdays.map(Number) : [new Date(`${localDate}T12:00:00`).getDay()];
    return weekdays.includes(new Date(`${localDate}T12:00:00`).getDay());
  }
  return true;
}

export function isCompletedOn(records: LocalRecord[], routine: LocalRecord, localDate: string): boolean {
  const dates = completionsFor(records, routine.remoteId, routine.scope);
  if (dates.includes(localDate)) return true;
  return localDate === todayLocalDate() && routine.data.completed === true;
}

export function routineStreak(records: LocalRecord[], routine: LocalRecord, today = todayLocalDate()): number {
  let cursor = isCompletedOn(records, routine, today) ? today : addDays(today, -1);
  let streak = 0;
  while (isCompletedOn(records, routine, cursor) && streak < 400) {
    if (isRoutineDue(routine, cursor)) streak += 1;
    else if (!isCompletedOn(records, routine, cursor)) break;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function dueRoutines(records: LocalRecord[], localDate: string, memberId: string): LocalRecord[] {
  return recordsOfKind(records, "routine").filter(item => item.scope === "personal" && item.ownerId === memberId && isRoutineDue(item, localDate));
}
