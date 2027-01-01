import { isoNow, todayLocalDate } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { isCompletedOn } from "@/lib/routines/progress";
import type { LocalRecord } from "@/lib/local/db";
import type { RecordInput } from "@/lib/sync/recordConvert";

interface ToggleRoutineArgs {
  records: LocalRecord[];
  routine: LocalRecord;
  localDate: string;
  save: (input: RecordInput) => Promise<LocalRecord | null>;
  remove: (item: LocalRecord) => Promise<void>;
}

export async function toggleRoutineCompletion({ records, routine, localDate, save, remove }: ToggleRoutineArgs): Promise<void> {
  const complete = !isCompletedOn(records, routine, localDate);
  const completionId = `${routine.remoteId}:${localDate}`;
  if (complete) {
    await save(portableInput("routineCompletions", {
      id: completionId, routineId: routine.remoteId, localDate, completedAt: isoNow(), note: null, createdAt: isoNow()
    }, routine.scope));
  } else {
    const existing = records.find(record => record.kind === "portable" && record.data.collection === "routineCompletions" && (record.data.value as { id?: string })?.id === completionId);
    if (existing) await remove(existing);
  }
  if (localDate === todayLocalDate()) {
    await save({ id: routine.remoteId, kind: "routine", scope: routine.scope, data: { ...routine.data, completed: complete, updatedAt: isoNow() } });
  }
}
