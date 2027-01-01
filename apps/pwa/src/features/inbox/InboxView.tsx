"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { Segmented } from "@/components/ui/Segmented";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useCapture } from "@/features/capture/CaptureProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { recordsOfKind, textOf } from "@/lib/records/query";
import type { LocalRecord } from "@/lib/local/db";

export function InboxView() {
  const { records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const { openCapture } = useCapture();
  const [show, setShow] = useState<"inbox" | "processed" | "archived">("inbox");
  const items = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === show);

  async function convert(item: LocalRecord, kind: "task" | "note") {
    const content = textOf(item.data.content);
    if (kind === "task") await save({ kind: "task", scope: item.scope, data: { title: content.slice(0, 120), isCompleted: false, priority: "normal", createdAt: isoNow(), updatedAt: isoNow() } });
    else await save(portableInput("notes", { id: crypto.randomUUID(), title: content.slice(0, 80), body: content, tags: [], bookmarked: false, createdAt: isoNow() }, item.scope));
    await save({ id: item.remoteId, kind: "capture", scope: item.scope, data: { ...item.data, status: "processed", convertedKind: kind, processedAt: isoNow() } });
  }

  return (
    <div className="module-page module-page--inbox">
      <PageHeader eyebrow="Quick capture" title="Inbox" status={items.length ? `${items.length} ${show}` : undefined} action={<button className="primary-button capture-cta" type="button" onClick={openCapture}>Capture</button>} />
      <div className="toolbar"><Segmented label="Inbox filter" value={show} onChange={setShow} options={[{ id: "inbox", label: "Inbox" }, { id: "processed", label: "Done" }, { id: "archived", label: "Archived" }]} /></div>
      {items.length === 0 ? <EmptyState title={`No ${show} captures`} action="Write a thought before it fades." cta={<button className="text-button" type="button" onClick={openCapture}>Capture</button>} /> : (
        <Group title="Captures" tone="steel">{items.map(item => (
          <div className="row" key={item.id}>
            <div className="row-main"><div className="row-title">{textOf(item.data.content)}</div><div className="row-meta">{item.scope}</div></div>
            {show === "inbox" ? <div className="row-actions">
              <button className="text-button" type="button" onClick={() => void convert(item, "task")}>Task</button>
              <button className="text-button" type="button" onClick={() => void convert(item, "note")}>Note</button>
              <button className="text-button" type="button" onClick={() => void save({ id: item.remoteId, kind: "capture", scope: item.scope, data: { ...item.data, status: "archived" } })}>Archive</button>
            </div> : null}
            <button className="icon-button" type="button" aria-label="Delete capture" onClick={() => void confirm("Delete this capture?").then(ok => { if (ok) void remove(item); })}><X size={16} /></button>
          </div>
        ))}</Group>
      )}
    </div>
  );
}
