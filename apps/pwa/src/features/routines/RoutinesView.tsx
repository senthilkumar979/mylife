"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { addDays, isoNow, todayLocalDate } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { recordsOfKind, textOf } from "@/lib/records/query";
import { isCompletedOn, isRoutineDue, routineStreak } from "@/lib/routines/progress";
import { routineSchema } from "@/lib/schemas";
import type { LocalRecord } from "@/lib/local/db";

export function RoutinesView() {
  const { records, save, remove, scope, setScope } = useWorkspace();
  const [name, setName] = useState("");
  const [recurrence, setRecurrence] = useState<"daily" | "weekly" | "custom">("daily");
  const [selectedDate, setSelectedDate] = useState(todayLocalDate());
  const routines = recordsOfKind(records, "routine").filter(item => item.data.archived !== true);
  const week = Array.from({ length: 7 }, (_, index) => addDays(todayLocalDate(), index - 6));

  async function addRoutine() {
    const parsed = routineSchema.safeParse({ name, recurrence, weekdays: recurrence === "daily" ? [0, 1, 2, 3, 4, 5, 6] : [new Date().getDay()] });
    if (!parsed.success) return;
    await save({ kind: "routine", scope, data: { ...parsed.data, completed: false, createdAt: isoNow(), updatedAt: isoNow() } });
    setName("");
  }

  async function toggle(item: LocalRecord, localDate: string) {
    const complete = !isCompletedOn(records, item, localDate);
    const completionId = `${item.remoteId}:${localDate}`;
    if (complete) await save(portableInput("routineCompletions", { id: completionId, routineId: item.remoteId, localDate, completedAt: isoNow(), note: null, createdAt: isoNow() }, item.scope));
    else {
      const existing = records.find(record => record.kind === "portable" && record.data.collection === "routineCompletions" && (record.data.value as { id?: string })?.id === completionId);
      if (existing) await remove(existing);
    }
    if (localDate === todayLocalDate()) await save({ id: item.remoteId, kind: "routine", scope: item.scope, data: { ...item.data, completed: complete, updatedAt: isoNow() } });
  }

  return (
    <>
      <PageHeader eyebrow="Daily rhythm" title="Routines and streaks." />
      <section className="panel panel-pad">
        <ScopeSwitch scope={scope} onChange={setScope} />
        <div className="filters">{week.map(day => <button key={day} className={selectedDate === day ? "primary-button" : "secondary-button"} onClick={() => setSelectedDate(day)}>{day.slice(5)}</button>)}</div>
        <form className="quick-add" onSubmit={event => { event.preventDefault(); void addRoutine(); }}>
          <input value={name} onChange={event => setName(event.target.value)} placeholder="Add a routine…" aria-label="Add routine" />
          <select value={recurrence} onChange={event => setRecurrence(event.target.value as typeof recurrence)} aria-label="Recurrence">
            <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="custom">Custom weekdays</option>
          </select>
          <button className="primary-button" type="submit" disabled={!name.trim()}>Add</button>
        </form>
        {routines.length === 0 ? <EmptyState title="No routines yet." action="Add one to start building your daily rhythm." /> : (
          <div className="list" style={{ marginTop: 16 }}>{routines.map(item => {
            const due = isRoutineDue(item, selectedDate);
            const done = isCompletedOn(records, item, selectedDate);
            return (
              <div className="row" key={item.id}>
                <button className={`check ${done ? "done" : ""}`} disabled={!due} aria-label={`Toggle ${textOf(item.data.name)}`} onClick={() => void toggle(item, selectedDate)} />
                <div className="row-main">
                  <div className="row-title">{textOf(item.data.name, "Routine")}</div>
                  <div className="row-meta">{due ? (done ? "Complete" : "Due") : "Not scheduled"} · streak {routineStreak(records, item)} · {item.scope}</div>
                </div>
                <button className="secondary-button" onClick={() => void save({ id: item.remoteId, kind: "routine", scope: item.scope, data: { ...item.data, archived: true, updatedAt: isoNow() } })}>Archive</button>
              </div>
            );
          })}</div>
        )}
      </section>
    </>
  );
}
