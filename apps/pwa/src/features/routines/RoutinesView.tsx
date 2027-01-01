"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { CheckButton } from "@/components/ui/CheckButton";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Sheet } from "@/components/ui/Sheet";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { addDays, isoNow, todayLocalDate, weekdayIndex } from "@/lib/dates";
import { recordsOfKind, textOf } from "@/lib/records/query";
import { isCompletedOn, isRoutineDue, routineStreak } from "@/lib/routines/progress";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { toggleRoutineCompletion } from "@/lib/routines/toggle";
import { routineSchema } from "@/lib/schemas";

const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

export function RoutinesView() {
  const { profile, records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const [name, setName] = useState("");
  const [recurrence, setRecurrence] = useState<"daily" | "weekly" | "custom">("daily");
  const [selectedDate, setSelectedDate] = useState(todayLocalDate());
  const [open, setOpen] = useState(false);
  const routines = recordsOfKind(records, "routine").filter(item => item.scope === "personal" && item.ownerId === profile?.memberId && item.data.archived !== true);
  const week = Array.from({ length: 7 }, (_, index) => addDays(todayLocalDate(), index - 6));
  const done = routines.filter(item => isRoutineDue(item, selectedDate) && isCompletedOn(records, item, selectedDate)).length;
  const dueCount = routines.filter(item => isRoutineDue(item, selectedDate)).length;

  async function addRoutine() {
    const parsed = routineSchema.safeParse({ name, recurrence, weekdays: recurrence === "daily" ? [0, 1, 2, 3, 4, 5, 6] : [new Date().getDay()] });
    if (!parsed.success) return;
    await save({ kind: "routine", scope: "personal", data: { ...parsed.data, completed: false, createdAt: isoNow(), updatedAt: isoNow() } });
    setName("");
    setOpen(false);
  }

  return (
    <div className="module-page module-page--routines">
      <PageHeader eyebrow={`Personal to ${profile?.displayName ?? "you"}`} title="My routines" status={`${done} of ${dueCount} complete`} action={<button className="primary-button" type="button" onClick={() => setOpen(true)}>New routine</button>} />
      {dueCount > 0 ? <section className="hero-card"><div className="hero-copy-block"><p className="hero-kicker">Selected day</p><h2 className="hero-title">{done} of {dueCount} routines kept</h2><p className="hero-copy">Check them off as you go. Streaks grow from days you actually complete.</p></div><div className="hero-ring"><ProgressRing value={dueCount ? (done / dueCount) * 100 : 0} label="Routine completion" caption="Done" tone="sage" /></div></section> : null}
      <div className="week-strip">{week.map(day => (
        <button key={day} type="button" className={`week-day ${selectedDate === day ? "selected" : ""}`} onClick={() => setSelectedDate(day)}>
          <span className="dow">{weekdays[weekdayIndex(day)]}</span>
          <span className="dom">{Number(day.slice(8))}</span>
        </button>
      ))}</div>
      {routines.length === 0 ? <EmptyState title="No routines yet" action="Create a routine for yourself. Only you can complete it." cta={<button className="text-button" type="button" onClick={() => setOpen(true)}>Add a routine</button>} /> : (
        <Group title={selectedDate === todayLocalDate() ? "Today" : selectedDate} tone="sage">
          {routines.map(item => {
            const due = isRoutineDue(item, selectedDate);
            const complete = isCompletedOn(records, item, selectedDate);
            return (
              <div className="row" key={item.id}>
                <CheckButton done={complete} disabled={!due} label={`Toggle ${textOf(item.data.name, "routine")}`} onToggle={() => void toggleRoutineCompletion({ memberId: profile?.memberId ?? "", records, routine: item, localDate: selectedDate, save, remove })} />
                <div className="row-main">
                  <div className={`row-title ${complete ? "done-text" : ""}`}>{textOf(item.data.name, "Routine")}</div>
                  <div className="row-meta">{due ? (complete ? "Complete" : "Due") : "Not scheduled"} · {routineStreak(records, item)} day streak</div>
                </div>
                <button className="text-button" type="button" onClick={() => void confirm("Archive this routine?").then(ok => { if (ok) void save({ id: item.remoteId, kind: "routine", scope: item.scope, data: { ...item.data, archived: true, updatedAt: isoNow() } }); })}>Archive</button>
              </div>
            );
          })}
        </Group>
      )}
      <Sheet open={open} title="New routine" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void addRoutine(); }}>
          <label>Name<input value={name} onChange={event => setName(event.target.value)} autoFocus /></label>
          <label>Repeat<select value={recurrence} onChange={event => setRecurrence(event.target.value as typeof recurrence)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="custom">This weekday</option></select></label>
          <button className="primary-button wide" type="submit" disabled={!name.trim()}>Add routine</button>
        </form>
      </Sheet>
    </div>
  );
}
