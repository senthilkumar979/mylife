"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface ConfirmContextValue {
  confirm: (message: string) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const close = useCallback((value: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(value);
    if (dialogRef.current?.open) dialogRef.current.close();
  }, []);

  const confirm = useCallback((next: string) => {
    setMessage(next);
    queueMicrotask(() => dialogRef.current?.showModal());
    return new Promise<boolean>(resolve => {
      resolver.current = resolve;
    });
  }, []);

  const value = useMemo(() => ({ confirm }), [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <dialog ref={dialogRef} className="sheet confirm-sheet" aria-label="Confirm action" onClose={() => close(false)}>
        <div className="sheet-card">
          <div className="sheet-head">
            <h2>Please confirm</h2>
          </div>
          <p className="confirm-copy">{message}</p>
          <div className="confirm-actions">
            <button className="secondary-button" type="button" onClick={() => close(false)}>Cancel</button>
            <button className="danger-button" type="button" onClick={() => close(true)}>Continue</button>
          </div>
        </div>
      </dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): (message: string) => Promise<boolean> {
  const value = useContext(ConfirmContext);
  if (!value) throw new Error("ConfirmProvider is missing.");
  return value.confirm;
}
