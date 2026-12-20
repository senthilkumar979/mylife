"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ClipboardList, Inbox } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { formatLongDate, isDueTodayOrOverdue, isoNow, todayLocalDate } from "@/lib/dates";
import { boolOf, recordsOfKind, textOf } from "@/lib/records/query";
import { dueRoutines, isCompletedOn } from "@/lib/routines/progress";

export function TodayView() {
  const { records, reminders, save, scope, setScope, online, pendingCount } = useWorkspace();
  const [capture, setCapture] = useState("");
  const today = todayLocalDate();
  const tasks = recordsOfKind(records, "task").filter(item => !boolOf(item.data.isCompleted) && isDueTodayOrOverdue(item.data.dueDate ?? today, today));
  const routines = dueRoutines(records, today);
  const done = routines.filter(item => isCompletedOn(records, item, today)).length;
  const inbox = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === "inbox");
  const upcoming = reminders.filter(item => item.status === "pending").sort((a, b) => a.dueAtMs - b.dueAtMs).slice(0, 4);

  async function addCapture() {
    if (!capture.trim()) return;
    await save({ kind: "capture", scope, data: { content: capture.trim(), status: "inbox", capturedAt: isoNow(), type: "idea" } });
    setCapture("");
  }

  return (
    <>
      <PageHeader eyebrow={formatLongDate()} title="Your day, in focus." />
      <section className="hero">
        <div className="eyebrow" style={{ color: "#c7c8d9" }}>Daily overview</div>
        <div className="hero-title">Make today count.</div>
        <div className="hero-sub">{online ? (pendingCount ? `${pendingCount} changes waiting to sync` : "Local data is in sync") : "Offline · showing this device"}</div>
        <div className="stat-row">
          <div className="stat"><div className="stat-icon"><Check size={15} /></div><div><div className="stat-value">{done}/{routines.length}</div><div className="stat-label">Routines complete</div></div></div>
          <div className="stat"><div className="stat-icon"><ClipboardList size={15} /></div><div><div className="stat-value">{tasks.length}</div><div className="stat-label">Tasks due</div></div></div>
          <div className="stat"><div className="stat-icon"><Inbox size={15} /></div><div><div className="stat-value">{inbox.length}</div><div className="stat-label">Inbox</div></div></div>
        </div>
      </section>
      <div className="dashboard-grid" style={{ marginTop: 18 }}>
        <div className="stack">
          <section className="panel panel-pad">
            <div className="section-head"><h2 className="section-title">Routines today</h2><Link href="/routines">Open</Link></div>
            {routines.length === 0 ? <EmptyState title="No routines scheduled today." action="Add a routine to start a daily rhythm." /> : (
              <div className="list">{routines.map(item => <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(item.data.name, "Routine")}</div><div className="row-meta">{isCompletedOn(records, item, today) ? "Complete" : "Still open"}</div></div></div>)}</div>
            )}
          </section>
          <section className="panel panel-pad">
            <div className="section-head"><h2 className="section-title">Tasks due today</h2><Link href="/tasks">Open</Link></div>
            {tasks.length === 0 ? <EmptyState title="Nothing due today." /> : (
              <div className="list">{tasks.map(item => <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(item.data.title, "Task")}</div><div className="row-meta">{textOf(item.data.dueDate, "Today")}</div></div></div>)}</div>
            )}
          </section>
        </div>
        <div className="stack">
          <section className="panel panel-pad">
            <div className="section-head"><h2 className="section-title">Quick capture</h2></div>
            <ScopeSwitch scope={scope} onChange={setScope} />
            <form className="quick-add" onSubmit={event => { event.preventDefault(); void addCapture(); }}>
              <input value={capture} onChange={event => setCapture(event.target.value)} placeholder="Capture a thought…" aria-label="Capture a thought" />
              <button className="primary-button" type="submit" disabled={!capture.trim()}>Save</button>
            </form>
          </section>
          <section className="panel panel-pad">
            <div className="section-head"><h2 className="section-title">Upcoming reminders</h2><Link href="/reminders">Open</Link></div>
            {upcoming.length === 0 ? <EmptyState title="No upcoming reminders." /> : (
              <div className="list">{upcoming.map(item => <div className="row" key={item.id}><div className="row-main"><div className="row-title">{item.title}</div><div className="row-meta">{new Date(item.dueAtMs).toLocaleString()}</div></div></div>)}</div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
