"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { portableRecords, portableValue, textOf } from "@/lib/records/query";

export function NotesView() {
  const { records, save, remove } = useWorkspace();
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
  }

  return (
    <>
      <PageHeader eyebrow="Knowledge" title="Notes you can find again." />
      <section className="panel panel-pad">
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void addNote(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
          <label>Note<textarea value={body} onChange={event => setBody(event.target.value)} /></label>
          <button className="primary-button" type="submit">Save note</button>
        </form>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search notes" aria-label="Search notes" />
        {notes.length === 0 ? <EmptyState title="No notes match." action="Write a note or convert a capture from Inbox." /> : (
          <div className="list" style={{ marginTop: 16 }}>{notes.map(item => {
            const value = portableValue(item);
            return (
              <div className="row" key={item.id}>
                <div className="row-main"><div className="row-title">{textOf(value.title, "Note")}</div><div className="row-meta">{textOf(value.body)}</div></div>
                <button className="secondary-button" onClick={() => void save(portableInput("notes", { ...value, bookmarked: value.bookmarked !== true }))}>{value.bookmarked === true ? "Bookmarked" : "Bookmark"}</button>
                <button className="icon-button" aria-label="Delete note" onClick={() => void remove(item)}>×</button>
              </div>
            );
          })}</div>
        )}
        {wisdom.length > 0 ? <div className="list" style={{ marginTop: 18 }}>{wisdom.map(item => { const value = portableValue(item); return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.quote, textOf(value.content, "Wisdom"))}</div><div className="row-meta">{textOf(value.author, "Imported wisdom")}</div></div></div>; })}</div> : null}
      </section>
    </>
  );
}
