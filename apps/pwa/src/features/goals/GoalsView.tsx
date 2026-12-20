"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, recordsOfKind, textOf } from "@/lib/records/query";
import { milestoneSchema } from "@/lib/schemas";

export function GoalsView() {
  const { records, save, remove } = useWorkspace();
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
  }

  return (
    <>
      <PageHeader eyebrow="Milestones" title="Goals with a next step." />
      <section className="panel panel-pad">
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void addGoal(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
          <label>Target date<input type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} /></label>
          <button className="primary-button" type="submit" disabled={!title.trim()}>Add goal</button>
        </form>
        {goals.length === 0 ? <EmptyState title="No goals yet." action="Add a milestone you want to move this month." /> : (
          <div className="list" style={{ marginTop: 16 }}>{goals.map(item => {
            const value = portableValue(item);
            const linked = Array.isArray(value.linkedTaskIds) ? value.linkedTaskIds.map(String) : [];
            const progress = numberOf(value.progress);
            const target = numberOf(value.target, 100) || 100;
            return (
              <div className="row" key={item.id}>
                <div className="row-main">
                  <div className="row-title">{textOf(value.title, "Goal")}</div>
                  <div className="row-meta">{textOf(value.targetDate, "No date")} · {progress}/{target} · {linked.length} linked tasks</div>
                  <label className="small">Link a task
                    <select defaultValue="" onChange={event => {
                      if (!event.target.value) return;
                      void save(portableInput("personalMilestones", { ...value, linkedTaskIds: [...new Set([...linked, event.target.value])] }));
                    }}>
                      <option value="">Choose task</option>
                      {tasks.map(task => <option key={task.id} value={task.remoteId}>{textOf(task.data.title, "Task")}</option>)}
                    </select>
                  </label>
                </div>
                <button className="secondary-button" onClick={() => void save(portableInput("personalMilestones", { ...value, progress: Math.min(target, progress + 10) }))}>+ Progress</button>
                <button className="icon-button" aria-label="Delete goal" onClick={() => void remove(item)}>×</button>
              </div>
            );
          })}</div>
        )}
      </section>
    </>
  );
}
