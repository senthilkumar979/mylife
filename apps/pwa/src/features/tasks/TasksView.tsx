"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { CheckButton } from "@/components/ui/CheckButton";
import { Segmented } from "@/components/ui/Segmented";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { TaskSheet } from "@/features/tasks/TaskSheet";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, todayLocalDate } from "@/lib/dates";
import { boolOf, recordsOfKind, textOf } from "@/lib/records/query";
import { taskSchema } from "@/lib/schemas";
import { taskBucket, taskBucketOrder, taskBucketTitle, taskBucketTone, type TaskBucket } from "@/lib/tasks/buckets";
import type { LocalRecord } from "@/lib/local/db";
import type { Priority, Recurrence } from "@/types/domain";

export function TasksView() {
  const { records, save, remove, scope, setScope, resolve } = useWorkspace();
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"open" | "done">("open");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LocalRecord | null>(null);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [tags, setTags] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const today = todayLocalDate();
  const tasks = useMemo(() => recordsOfKind(records, "task").filter(item => {
    const matchesQuery = textOf(item.data.title).toLowerCase().includes(query.toLowerCase()) || textOf(item.data.tags).toLowerCase().includes(query.toLowerCase());
    const done = boolOf(item.data.isCompleted);
    return matchesQuery && (filter === "done" ? done : !done);
  }), [records, query, filter]);

  function startEdit(item?: LocalRecord) {
    setEditing(item ?? null);
    setTitle(textOf(item?.data.title));
    setDueDate(textOf(item?.data.dueDate));
    setPriority((item?.data.priority as Priority) || "normal");
    setTags(Array.isArray(item?.data.tags) ? item.data.tags.join(", ") : "");
    setRecurrence((item?.data.recurrence as Recurrence) || "none");
    setOpen(true);
  }

  async function submit() {
    const parsed = taskSchema.safeParse({ title, dueDate: dueDate || null, priority, tags: tags.split(",").map(tag => tag.trim()).filter(Boolean), recurrence, isCompleted: boolOf(editing?.data.isCompleted) });
    if (!parsed.success) return;
    await save({ id: editing?.remoteId || undefined, kind: "task", scope: editing?.scope ?? scope, data: { ...parsed.data, createdAt: editing?.data.createdAt ?? isoNow(), updatedAt: isoNow(), completedAt: parsed.data.isCompleted ? editing?.data.completedAt ?? isoNow() : null } });
    setOpen(false);
  }

  const groups = taskBucketOrder.map(bucket => ({ bucket, items: tasks.filter(item => taskBucket(item.data.dueDate, boolOf(item.data.isCompleted), today) === bucket) })).filter(group => group.items.length > 0);

  return (
    <div className="module-page module-page--tasks">
      <PageHeader eyebrow="Quick tasks" title="Tasks" action={<button className="primary-button" type="button" onClick={() => startEdit()}>New task</button>} />
      <input className="search-field" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search" aria-label="Search tasks" />
      <div className="toolbar"><Segmented label="Task filter" value={filter} onChange={setFilter} options={[{ id: "open", label: "Open" }, { id: "done", label: "Done" }]} /></div>
      {tasks.length === 0 ? <EmptyState title={filter === "done" ? "No completed tasks" : "No open tasks"} action="Add something when it needs your attention." cta={<button className="text-button" type="button" onClick={() => startEdit()}>New task</button>} /> : groups.map(group => (
        <Group key={group.bucket} title={taskBucketTitle[group.bucket as TaskBucket]} tone={taskBucketTone[group.bucket as TaskBucket]}>
          {group.items.map(item => {
            const done = boolOf(item.data.isCompleted);
            return (
              <div className={`row ${item.syncState === "conflict" ? "conflict" : ""}`} key={item.id}>
                <CheckButton done={done} label={`Toggle ${textOf(item.data.title, "task")}`} onToggle={() => void save({ id: item.remoteId, kind: "task", scope: item.scope, data: { ...item.data, isCompleted: !done, completedAt: !done ? isoNow() : null, updatedAt: isoNow() } })} />
                <button className="row-main" type="button" onClick={() => startEdit(item)}>
                  <div className={`row-title ${done ? "done-text" : ""}`}>{textOf(item.data.title, "Task")}</div>
                  <div className="row-meta">{textOf(item.data.dueDate, "No date")} · {textOf(item.data.priority, "normal")}</div>
                </button>
                {item.syncState === "conflict" ? <div className="row-actions"><button className="text-button" type="button" onClick={() => void resolve(item, "local")}>Keep mine</button><button className="text-button" type="button" onClick={() => void resolve(item, "remote")}>Keep theirs</button></div> : <button className="icon-button" type="button" aria-label="Delete task" onClick={() => void confirm("Delete this task?").then(ok => { if (ok) void remove(item); })}><X size={16} /></button>}
              </div>
            );
          })}
        </Group>
      ))}
      <TaskSheet open={open} isNew={!editing} title={title} dueDate={dueDate} priority={priority} tags={tags} recurrence={recurrence} scope={scope} onScope={setScope} onTitle={setTitle} onDueDate={setDueDate} onPriority={setPriority} onTags={setTags} onRecurrence={setRecurrence} onClose={() => setOpen(false)} onSave={() => void submit()} />
    </div>
  );
}
