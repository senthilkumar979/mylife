"use client";

import { Sheet } from "@/components/ui/Sheet";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import type { Priority, Recurrence } from "@/types/domain";

interface TaskSheetProps {
  open: boolean;
  isNew: boolean;
  title: string;
  dueDate: string;
  priority: Priority;
  tags: string;
  recurrence: Recurrence;
  scope: "personal" | "family";
  onScope: (scope: "personal" | "family") => void;
  onTitle: (value: string) => void;
  onDueDate: (value: string) => void;
  onPriority: (value: Priority) => void;
  onTags: (value: string) => void;
  onRecurrence: (value: Recurrence) => void;
  onClose: () => void;
  onSave: () => void;
}

export function TaskSheet(props: TaskSheetProps) {
  return (
    <Sheet open={props.open} title={props.isNew ? "New task" : "Edit task"} onClose={props.onClose}>
      <form className="sheet-form" onSubmit={event => { event.preventDefault(); props.onSave(); }}>
        {props.isNew ? <ScopeSwitch scope={props.scope} onChange={props.onScope} /> : null}
        <label>Title<input value={props.title} onChange={event => props.onTitle(event.target.value)} autoFocus /></label>
        <label>Due date<input type="date" value={props.dueDate} onChange={event => props.onDueDate(event.target.value)} /></label>
        <label>Priority<select value={props.priority} onChange={event => props.onPriority(event.target.value as Priority)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label>Tags<input value={props.tags} onChange={event => props.onTags(event.target.value)} placeholder="home, work" /></label>
        <label>Repeat<select value={props.recurrence} onChange={event => props.onRecurrence(event.target.value as Recurrence)}><option value="none">None</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
        <button className="primary-button wide" type="submit" disabled={!props.title.trim()}>Save task</button>
      </form>
    </Sheet>
  );
}
