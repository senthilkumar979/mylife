"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { ScopeSwitch } from "@/components/ui/ScopeSwitch";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";

interface CaptureContextValue {
  openCapture: () => void;
}

const CaptureContext = createContext<CaptureContextValue | null>(null);

export function CaptureProvider({ children }: { children: ReactNode }) {
  const { save, scope, setScope } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const value = useMemo(() => ({ openCapture: () => setOpen(true) }), []);

  async function submit() {
    if (!text.trim()) return;
    await save({ kind: "capture", scope, data: { content: text.trim(), status: "inbox", type: "idea", capturedAt: isoNow() } });
    setText("");
    setOpen(false);
  }

  return (
    <CaptureContext.Provider value={value}>
      {children}
      <Sheet open={open} title="Capture" onClose={() => setOpen(false)}>
        <form className="sheet-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <ScopeSwitch scope={scope} onChange={setScope} />
          <label>Thought<textarea name="capture-thought" value={text} onChange={event => setText(event.target.value)} placeholder="Write it before it fades." autoFocus /></label>
          <button className="primary-button wide" type="submit" disabled={!text.trim()}>Save to inbox</button>
        </form>
      </Sheet>
    </CaptureContext.Provider>
  );
}

export function useCapture(): CaptureContextValue {
  const value = useContext(CaptureContext);
  if (!value) throw new Error("CaptureProvider is missing.");
  return value;
}
