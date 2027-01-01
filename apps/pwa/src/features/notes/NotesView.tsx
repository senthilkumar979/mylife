"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { portableRecords, portableValue, textOf } from "@/lib/records/query";

export function NotesView() {
  const { records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const notes = useMemo(() => portableRecords(records, "notes").filter(item => {
    const value = portableValue(item);
    const haystack = `${textOf(value.title)} ${textOf(value.body)} ${Array.isArray(value.tags) ? value.tags.join(" ") : ""}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  }), [records, query]);
  const wisdom = portableRecords(records, "wisdomEntries");

  async function addNote() {
    if (!title.trim() && !body.trim()) return;
    await save(portableInput("notes", { id: crypto.randomUUID(), title: title.trim() || "Untitled", body: body.trim(), tags: [], bookmarked: false, createdAt: isoNow() }));
    setTitle("");
    setBody("");
    setOpen(false);
  }

  return (
    <div className="module-page module-page--notes">
      <PageHeader eyebrow="Knowledge" title="Notes" action={<button className="primary-button" type="button" onClick={() => setOpen(true)}>New note</button>} />
      <input className="search-field" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search" aria-label="Search notes" />
      {notes.length === 0 ? <EmptyState title="No notes match" action="Write a note, or convert a capture from Inbox." cta={<button className="text-button" type="button" onClick={() => setOpen(true)}>New note</button>} /> : (
        <Group title="Your notes" tone="indigo">{notes.map(item => {
          const value = portableValue(item);
          return (
            <div className="row" key={item.id}>
              <div className="row-main"><div className="row-title">{textOf(value.title, "Note")}</div><div className="row-meta">{textOf(value.body)}</div></div>
              <button className="text-button" type="button" onClick={() => void save(portableInput("notes", { ...value, bookmarked: value.bookmarked !== true }))}>{value.bookmarked === true ? "Saved" : "Bookmark"}</button>
              <button className="icon-button" type="button" aria-label="Delete note" onClick={() => void confirm("Delete this note?").then(ok => { if (ok) void remove(item); })}><X size={16} /></button>
            </div>
          );
        })}</Group>
      )}
      {wisdom.length > 0 ? <Group title="Wisdom" tone="fern">{wisdom.map(item => { const value = portableValue(item); return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.quote, textOf(value.content, "Wisdom"))}</div><div className="row-meta">{textOf(value.author, "Imported")}</div></div></div>; })}</Group> : null}
      <Sheet open={open} title="New note" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void addNote(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} autoFocus /></label>
          <label>Note<textarea value={body} onChange={event => setBody(event.target.value)} /></label>
          <button className="primary-button wide" type="submit">Save note</button>
        </form>
      </Sheet>
    </div>
  );
}
