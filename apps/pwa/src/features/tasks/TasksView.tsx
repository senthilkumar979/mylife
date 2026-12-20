"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { boolOf, recordsOfKind, textOf } from "@/lib/records/query";
import { taskSchema } from "@/lib/schemas";
import type { LocalRecord } from "@/lib/local/db";
import type { Priority, Recurrence } from "@/types/domain";

export function TasksView() {
  const { records, save, remove, scope, setScope, resolve } = useWorkspace();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [editing, setEditing] = useState<LocalRecord | null>(null);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [tags, setTags] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const tasks = useMemo(() => recordsOfKind(records, "task").filter(item => {
    const matchesQuery = textOf(item.data.title).toLowerCase().includes(query.toLowerCase()) || textOf(item.data.tags).toLowerCase().includes(query.toLowerCase());
    const done = boolOf(item.data.isCompleted);
    return matchesQuery && (filter === "all" || (filter === "done" ? done : !done));
  }), [records, query, filter]);

  function startEdit(item?: LocalRecord) {
    setEditing(item ?? { id: "", remoteId: "", kind: "task", scope, ownerId: "", familyId: "", updatedAt: 0, version: 0, data: {}, syncState: "synced" });
    setTitle(textOf(item?.data.title));
    setDueDate(textOf(item?.data.dueDate));
    setPriority((item?.data.priority as Priority) || "normal");
    setTags(Array.isArray(item?.data.tags) ? item.data.tags.join(", ") : "");
    setRecurrence((item?.data.recurrence as Recurrence) || "none");
  }

  async function submit() {
    const parsed = taskSchema.safeParse({ title, dueDate: dueDate || null, priority, tags: tags.split(",").map(tag => tag.trim()).filter(Boolean), recurrence, isCompleted: boolOf(editing?.data.isCompleted) });
    if (!parsed.success) return;
    await save({
      id: editing?.remoteId || undefined,
      kind: "task",
      scope: editing?.scope ?? scope,
      data: { ...parsed.data, createdAt: editing?.data.createdAt ?? isoNow(), updatedAt: isoNow(), completedAt: parsed.data.isCompleted ? editing?.data.completedAt ?? isoNow() : null }
    });
    setEditing(null);
  }

  return (
    <>
      <PageHeader eyebrow="Quick tasks" title="What needs attention." />
      <section className="panel panel-pad">
        <ScopeSwitch scope={scope} onChange={setScope} />
        <div className="filters">
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tasks" aria-label="Search tasks" />
          <select value={filter} onChange={event => setFilter(event.target.value as typeof filter)} aria-label="Filter tasks">
            <option value="open">Open</option><option value="done">Done</option><option value="all">All</option>
          </select>
          <button className="primary-button" type="button" onClick={() => startEdit()}>New task</button>
        </div>
        {editing ? (
          <form className="form-grid" onSubmit={event => { event.preventDefault(); void submit(); }}>
            <label>Title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
            <label>Due date<input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></label>
            <label>Priority<select value={priority} onChange={event => setPriority(event.target.value as Priority)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
            <label>Tags<input value={tags} onChange={event => setTags(event.target.value)} placeholder="home, work" /></label>
            <label>Repeat<select value={recurrence} onChange={event => setRecurrence(event.target.value as Recurrence)}><option value="none">None</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
            <button className="primary-button" type="submit">Save task</button>
            <button className="secondary-button" type="button" onClick={() => setEditing(null)}>Cancel</button>
          </form>
        ) : null}
        {tasks.length === 0 ? <EmptyState title="No tasks match this view." action="Create a task when something needs your attention." /> : (
          <div className="list">{tasks.map(item => (
            <div className={`row ${item.syncState === "conflict" ? "conflict" : ""}`} key={item.id}>
              <button className={`check ${boolOf(item.data.isCompleted) ? "done" : ""}`} aria-label="Toggle task" onClick={() => void save({ id: item.remoteId, kind: "task", scope: item.scope, data: { ...item.data, isCompleted: !boolOf(item.data.isCompleted), completedAt: !boolOf(item.data.isCompleted) ? isoNow() : null, updatedAt: isoNow() } })} />
              <div className="row-main"><div className={`row-title ${boolOf(item.data.isCompleted) ? "done-text" : ""}`}>{textOf(item.data.title, "Task")}</div><div className="row-meta">{textOf(item.data.dueDate, "No due date")} · {textOf(item.data.priority, "normal")} · {item.scope}</div></div>
              {item.syncState === "conflict" ? <><button className="secondary-button" onClick={() => void resolve(item, "local")}>Keep mine</button><button className="secondary-button" onClick={() => void resolve(item, "remote")}>Keep theirs</button></> : null}
              <button className="secondary-button" onClick={() => startEdit(item)}>Edit</button>
              <button className="icon-button" aria-label="Delete task" onClick={() => void remove(item)}>×</button>
            </div>
          ))}</div>
        )}
      </section>
    </>
  );
}
