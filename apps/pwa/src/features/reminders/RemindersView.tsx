"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { callCloud } from "@/lib/firebase/call";
import { localDb } from "@/lib/local/db";
import type { Recurrence } from "@/types/domain";

export function RemindersView() {
  const { reminders, setNotice } = useWorkspace();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [enabled, setEnabled] = useState(true);
  const upcoming = reminders.filter(item => item.status === "pending").sort((a, b) => a.dueAtMs - b.dueAtMs);

  useEffect(() => {
    void localDb.preferences.get("remindersEnabled").then(row => {
      if (row?.value === "false") setEnabled(false);
    });
  }, []);

  async function schedule() {
    if (!title.trim() || !due) return;
    try {
      await callCloud("scheduleReminder", { title: title.trim(), body: "A reminder from MyLife.", dueAtMs: new Date(due).getTime(), recurrence });
      setTitle("");
      setDue("");
      setOpen(false);
      setNotice({ kind: "success", text: "Reminder scheduled for your family devices." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not schedule reminder." });
    }
  }

  async function cancel(reminderId: string) {
    if (!await confirm("Cancel this reminder?")) return;
    try {
      await callCloud("cancelReminder", { reminderId });
      setNotice({ kind: "success", text: "Reminder cancelled." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not cancel reminder." });
    }
  }

  async function savePreference(next: boolean) {
    setEnabled(next);
    await localDb.preferences.put({ id: "remindersEnabled", value: next ? "true" : "false" });
  }

  return (
    <div className="module-page module-page--reminders">
      <PageHeader eyebrow="Family alerts" title="Reminders" action={<button className="primary-button" type="button" onClick={() => setOpen(true)}>New reminder</button>} />
      <Group tone="fern">
        <label className="row"><input type="checkbox" checked={enabled} onChange={event => void savePreference(event.target.checked)} /> Show reminder prompts on this device</label>
      </Group>
      {upcoming.length === 0 ? <EmptyState title="No upcoming reminders" action="Schedule one for your family devices." cta={<button className="text-button" type="button" onClick={() => setOpen(true)}>New reminder</button>} /> : (
        <Group title="Upcoming" tone="fern">{upcoming.map(item => (
          <div className="row" key={item.id}>
            <div className="row-main"><div className="row-title">{item.title}</div><div className="row-meta">{new Date(item.dueAtMs).toLocaleString()} · {item.recurrence ?? "once"}</div></div>
            <button className="text-button" type="button" onClick={() => void cancel(item.id)}>Cancel</button>
          </div>
        ))}</Group>
      )}
      <Sheet open={open} title="New reminder" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void schedule(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} autoFocus /></label>
          <label>When<input type="datetime-local" value={due} onChange={event => setDue(event.target.value)} /></label>
          <label>Repeat<select value={recurrence} onChange={event => setRecurrence(event.target.value as Recurrence)}><option value="none">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
          <button className="primary-button wide" type="submit" disabled={!title.trim() || !due}>Schedule</button>
        </form>
      </Sheet>
    </div>
  );
}
