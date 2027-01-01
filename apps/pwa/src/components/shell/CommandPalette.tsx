"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { accountNav, lifeNav, primaryNav } from "@/components/shell/nav";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { portableRecords, portableValue, recordsOfKind, textOf } from "@/lib/records/query";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onCapture: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  href?: string;
  capture?: boolean;
}

export function CommandPalette({ open, onClose, onCapture }: CommandPaletteProps) {
  const router = useRouter();
  const { records } = useWorkspace();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const items = useMemo(() => {
    const pages: CommandItem[] = [...primaryNav, ...lifeNav, ...accountNav].map(item => ({
      id: item.href, label: item.label, hint: "Go to", href: item.href
    }));
    const actions: CommandItem[] = [{ id: "capture", label: "Capture a thought", hint: "Action", capture: true }];
    const tasks = recordsOfKind(records, "task").slice(0, 8).map(item => ({
      id: item.id, label: textOf(item.data.title, "Task"), hint: "Task", href: "/tasks"
    }));
    const notes = portableRecords(records, "notes").slice(0, 6).map(item => ({
      id: item.id, label: textOf(portableValue(item).title, "Note"), hint: "Note", href: "/notes"
    }));
    const captures = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === "inbox").slice(0, 6).map(item => ({
      id: item.id, label: textOf(item.data.content, "Capture"), hint: "Inbox", href: "/inbox"
    }));
    const haystack = [...actions, ...pages, ...tasks, ...notes, ...captures];
    const needle = query.trim().toLowerCase();
    return needle ? haystack.filter(item => `${item.label} ${item.hint}`.toLowerCase().includes(needle)) : haystack.slice(0, 12);
  }, [query, records]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      node.querySelector("input")?.focus();
    }
    if (!open && node.open) node.close();
    if (open) {
      setQuery("");
      setIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  function run(item: CommandItem) {
    onClose();
    if (item.capture) onCapture();
    else if (item.href) router.push(item.href);
  }

  return (
    <dialog ref={dialogRef} className="command" aria-label="Search MyLife" onClose={onClose}>
      <div className="command-card">
        <div className="command-search">
          <Search size={16} />
          <input
            autoFocus
            name="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search pages, tasks, notes"
            aria-label="Search MyLife"
            onKeyDown={event => {
              if (event.key === "ArrowDown") { event.preventDefault(); setIndex(current => Math.min(items.length - 1, current + 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setIndex(current => Math.max(0, current - 1)); }
              if (event.key === "Enter" && items[index]) { event.preventDefault(); run(items[index]); }
            }}
          />
        </div>
        <div className="command-list" role="listbox">
          {items.length === 0 ? <div className="empty"><p className="empty-title">No matches</p></div> : items.map((item, itemIndex) => (
            <button key={item.id} className={`command-item ${itemIndex === index ? "active" : ""}`} type="button" onClick={() => run(item)}>
              <span>{item.label}</span>
              <small>{item.hint}</small>
            </button>
          ))}
        </div>
        <div className="command-foot"><span>↑↓ navigate</span><span>↵ select</span><span>esc close</span></div>
      </div>
    </dialog>
  );
}
