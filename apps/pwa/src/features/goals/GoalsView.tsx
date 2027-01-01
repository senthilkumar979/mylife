"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, recordsOfKind, textOf } from "@/lib/records/query";
import { milestoneSchema } from "@/lib/schemas";

export function GoalsView() {
  const { records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const goals = portableRecords(records, "personalMilestones");
  const tasks = recordsOfKind(records, "task");

  async function addGoal() {
    const parsed = milestoneSchema.safeParse({ title, targetDate: targetDate || null, progress: 0, status: "active" });
    if (!parsed.success) return;
    await save(portableInput("personalMilestones", { ...parsed.data, id: crypto.randomUUID(), createdAt: isoNow(), linkedTaskIds: [] }));
    setTitle("");
    setTargetDate("");
    setOpen(false);
  }

  return (
    <div className="module-page module-page--goals">
      <PageHeader eyebrow="Longer-term direction" title="Goals" action={<button className="primary-button" type="button" onClick={() => setOpen(true)}>New goal</button>} />
      {goals.length === 0 ? <EmptyState title="No goals yet" action="Name a milestone you want to move this month." cta={<button className="text-button" type="button" onClick={() => setOpen(true)}>Add a goal</button>} /> : (
        <div className="goal-grid">{goals.map(item => {
          const value = portableValue(item);
          const linked = Array.isArray(value.linkedTaskIds) ? value.linkedTaskIds.map(String) : [];
          const progress = numberOf(value.progress);
          const target = numberOf(value.target, 100) || 100;
          const percent = Math.min(100, Math.round((progress / target) * 100));
          return (
            <article className="goal-card" key={item.id}>
              <ProgressRing value={percent} label={`${textOf(value.title, "Goal")} progress`} size={80} tone="plum" />
              <div className="goal-copy">
                <div className="row-title">{textOf(value.title, "Goal")}</div>
                <div className="row-meta">{textOf(value.targetDate, "No date")} · {progress}/{target}</div>
                <label className="small stack-gap">Link a task
                  <select defaultValue="" onChange={event => {
                    if (!event.target.value) return;
                    void save(portableInput("personalMilestones", { ...value, linkedTaskIds: [...new Set([...linked, event.target.value])] }));
                  }}>
                    <option value="">Choose task</option>
                    {tasks.map(task => <option key={task.id} value={task.remoteId}>{textOf(task.data.title, "Task")}</option>)}
                  </select>
                </label>
                {linked.length > 0 ? <div className="row-meta">{linked.length} linked task{linked.length === 1 ? "" : "s"}</div> : null}
                <div className="header-actions card-actions">
                  <button className="secondary-button" type="button" onClick={() => void save(portableInput("personalMilestones", { ...value, progress: Math.min(target, progress + 10) }))}>+10</button>
                  <button className="text-button" type="button" onClick={() => void confirm("Delete this goal?").then(ok => { if (ok) void remove(item); })}>Delete</button>
                </div>
              </div>
            </article>
          );
        })}</div>
      )}
      <Sheet open={open} title="New goal" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void addGoal(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} autoFocus /></label>
          <label>Target date<input type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} /></label>
          <button className="primary-button wide" type="submit" disabled={!title.trim()}>Add goal</button>
        </form>
      </Sheet>
    </div>
  );
}
