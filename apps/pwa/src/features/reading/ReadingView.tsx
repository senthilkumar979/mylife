"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Sheet } from "@/components/ui/Sheet";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, todayLocalDate } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { numberOf, portableRecords, portableValue, textOf } from "@/lib/records/query";
import { bookSchema } from "@/lib/schemas";

export function ReadingView() {
  const { records, save, remove } = useWorkspace();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pagesByBook, setPagesByBook] = useState<Record<string, string>>({});
  const books = portableRecords(records, "books");
  const sessions = portableRecords(records, "readingSessions");
  const pages = sessions.reduce((sum, item) => sum + numberOf(portableValue(item).pagesRead), 0);

  async function addBook() {
    const parsed = bookSchema.safeParse({ title, author, currentPage: 0, status: "reading" });
    if (!parsed.success) return;
    await save(portableInput("books", { ...parsed.data, id: crypto.randomUUID(), createdAt: isoNow() }));
    setTitle("");
    setAuthor("");
    setOpen(false);
  }

  async function logSession(bookId: string, pagesRead: number) {
    if (pagesRead <= 0) return;
    await save(portableInput("readingSessions", { id: crypto.randomUUID(), bookId, localDate: todayLocalDate(), pagesRead, startedAt: isoNow(), endedAt: isoNow() }));
    const book = books.find(item => item.remoteId === bookId);
    if (!book) return;
    const value = portableValue(book);
    await save(portableInput("books", { ...value, currentPage: numberOf(value.currentPage) + pagesRead, status: "reading" }));
    setPagesByBook(current => ({ ...current, [bookId]: "" }));
  }

  return (
    <div className="module-page module-page--reading">
      <PageHeader eyebrow="Personal library" title="Reading" status={`${books.length} ${books.length === 1 ? "book" : "books"} · ${pages} ${pages === 1 ? "page" : "pages"}`} action={<button className="primary-button" type="button" onClick={() => setOpen(true)}>New book</button>} />
      {books.length === 0 ? <EmptyState title="Nothing on the shelf" action="Add a book or article you are reading." cta={<button className="text-button" type="button" onClick={() => setOpen(true)}>Add a book</button>} /> : (
        <div className="book-grid">{books.map(item => {
          const value = portableValue(item);
          const amount = Number(pagesByBook[item.remoteId] || "10");
          return (
            <article className="book-card" key={item.id}>
              <div className="icon-tile tone-steel"><BookOpen size={16} /></div>
              <div className="row-title card-title">{textOf(value.title, "Book")}</div>
              <div className="row-meta">{textOf(value.author, "Unknown author")} · page {numberOf(value.currentPage)}</div>
              <div className="header-actions card-actions">
                <input className="pages-input" aria-label={`Pages read for ${textOf(value.title, "book")}`} inputMode="numeric" value={pagesByBook[item.remoteId] ?? "10"} onChange={event => setPagesByBook(current => ({ ...current, [item.remoteId]: event.target.value }))} />
                <button className="secondary-button" type="button" onClick={() => void logSession(item.remoteId, amount)}>Log</button>
                <button className="text-button" type="button" onClick={() => void confirm("Delete this book?").then(ok => { if (ok) void remove(item); })}>Delete</button>
              </div>
            </article>
          );
        })}</div>
      )}
      <Sheet open={open} title="New book" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void addBook(); }}>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} autoFocus /></label>
          <label>Author<input value={author} onChange={event => setAuthor(event.target.value)} /></label>
          <button className="primary-button wide" type="submit" disabled={!title.trim()}>Add book</button>
        </form>
      </Sheet>
    </div>
  );
}
