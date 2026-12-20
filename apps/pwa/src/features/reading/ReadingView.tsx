"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, todayLocalDate } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, textOf } from "@/lib/records/query";
import { bookSchema } from "@/lib/schemas";

export function ReadingView() {
  const { records, save, remove } = useWorkspace();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const books = portableRecords(records, "books");
  const sessions = portableRecords(records, "readingSessions");
  const pages = sessions.reduce((sum, item) => sum + numberOf(portableValue(item).pagesRead), 0);

  async function addBook() {
    const parsed = bookSchema.safeParse({ title, author, currentPage: 0, status: "reading" });
    if (!parsed.success) return;
    await save(portableInput("books", { ...parsed.data, id: crypto.randomUUID(), createdAt: isoNow() }));
    setTitle("");
    setAuthor("");
  }

  async function logSession(bookId: string, pagesRead: number) {
    if (pagesRead <= 0) return;
    await save(portableInput("readingSessions", { id: crypto.randomUUID(), bookId, localDate: todayLocalDate(), pagesRead, startedAt: isoNow(), endedAt: isoNow() }));
    const book = books.find(item => item.remoteId === bookId);
    if (!book) return;
    const value = portableValue(book);
    await save(portableInput("books", { ...value, currentPage: numberOf(value.currentPage) + pagesRead, status: "reading" }));
  }

  return (
    <>
      <PageHeader eyebrow="Learning" title="Reading, without clutter." />
      <section className="panel panel-pad">
        <p className="muted small">{books.length} books · {sessions.length} sessions · {pages} pages logged</p>
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void addBook(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
          <label>Author<input value={author} onChange={event => setAuthor(event.target.value)} /></label>
          <button className="primary-button" type="submit" disabled={!title.trim()}>Add book</button>
        </form>
        {books.length === 0 ? <EmptyState title="No books yet." action="Add a book or article you are reading." /> : (
          <div className="list" style={{ marginTop: 16 }}>{books.map(item => {
            const value = portableValue(item);
            return (
              <div className="row" key={item.id}>
                <div className="row-main">
                  <div className="row-title">{textOf(value.title, "Book")}</div>
                  <div className="row-meta">{textOf(value.author, "Unknown author")} · page {numberOf(value.currentPage)} · {textOf(value.status, "planned")}</div>
                </div>
                <button className="secondary-button" onClick={() => void logSession(item.remoteId, 10)}>Log 10 pages</button>
                <button className="icon-button" aria-label="Delete book" onClick={() => void remove(item)}>×</button>
              </div>
            );
          })}</div>
        )}
      </section>
    </>
  );
}
