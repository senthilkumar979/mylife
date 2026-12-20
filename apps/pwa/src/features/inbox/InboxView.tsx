"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { recordsOfKind, textOf } from "@/lib/records/query";
import type { LocalRecord } from "@/lib/local/db";

export function InboxView() {
  const { records, save, remove, scope, setScope } = useWorkspace();
  const [capture, setCapture] = useState("");
  const [show, setShow] = useState<"inbox" | "processed" | "archived">("inbox");
  const items = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === show);

  async function convert(item: LocalRecord, kind: "task" | "note") {
    const content = textOf(item.data.content);
    if (kind === "task") await save({ kind: "task", scope: item.scope, data: { title: content.slice(0, 120), isCompleted: false, priority: "normal", createdAt: isoNow(), updatedAt: isoNow() } });
    else await save(portableInput("notes", { id: crypto.randomUUID(), title: content.slice(0, 80), body: content, tags: [], bookmarked: false, createdAt: isoNow() }, item.scope));
    await save({ id: item.remoteId, kind: "capture", scope: item.scope, data: { ...item.data, status: "processed", convertedKind: kind, processedAt: isoNow() } });
  }

  return (
    <>
      <PageHeader eyebrow="Capture" title="Inbox, then process." />
      <section className="panel panel-pad">
        <ScopeSwitch scope={scope} onChange={setScope} />
        <form className="quick-add" onSubmit={event => { event.preventDefault(); if (!capture.trim()) return; void save({ kind: "capture", scope, data: { content: capture.trim(), status: "inbox", type: "idea", capturedAt: isoNow() } }).then(() => setCapture("")); }}>
          <input value={capture} onChange={event => setCapture(event.target.value)} placeholder="Capture a thought…" aria-label="Capture a thought" />
          <button className="primary-button" type="submit" disabled={!capture.trim()}>Save</button>
        </form>
        <div className="filters" style={{ marginTop: 16 }}>
          {(["inbox", "processed", "archived"] as const).map(value => <button key={value} className={show === value ? "primary-button" : "secondary-button"} onClick={() => setShow(value)}>{value}</button>)}
        </div>
        {items.length === 0 ? <EmptyState title={`No ${show} captures.`} action="Capture something when an idea appears." /> : (
          <div className="list">{items.map(item => (
            <div className="row" key={item.id}>
              <div className="row-main"><div className="row-title">{textOf(item.data.content)}</div><div className="row-meta">{item.scope}</div></div>
              {show === "inbox" ? <>
                <button className="secondary-button" onClick={() => void convert(item, "task")}>To task</button>
                <button className="secondary-button" onClick={() => void convert(item, "note")}>To note</button>
                <button className="secondary-button" onClick={() => void save({ id: item.remoteId, kind: "capture", scope: item.scope, data: { ...item.data, status: "archived" } })}>Archive</button>
              </> : null}
              <button className="icon-button" aria-label="Delete capture" onClick={() => void remove(item)}>×</button>
            </div>
          ))}</div>
        )}
      </section>
    </>
  );
}
