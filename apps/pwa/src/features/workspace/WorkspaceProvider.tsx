"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useWorkspaceState } from "@/features/workspace/useWorkspaceState";
import { saveRecord, removeRecord, resolveConflict, type RecordInput } from "@/lib/sync/records";
import type { LocalRecord } from "@/lib/local/db";
import type { Notice, UserProfile } from "@/types/domain";

interface WorkspaceContextValue {
  profile: UserProfile | null;
  setProfile: (profile: UserProfile | null) => void;
  booting: boolean;
  bootError: string | null;
  retryBoot: () => void;
  records: LocalRecord[];
  reminders: ReturnType<typeof useWorkspaceState>["reminders"];
  notice: Notice | null;
  setNotice: (notice: Notice | null) => void;
  online: boolean;
  pendingCount: number;
  scope: "personal" | "family";
  setScope: (scope: "personal" | "family") => void;
  save: (input: RecordInput) => Promise<LocalRecord | null>;
  remove: (item: LocalRecord) => Promise<void>;
  resolve: (item: LocalRecord, choice: "local" | "remote") => Promise<void>;
  refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const state = useWorkspaceState();
  const value = useMemo<WorkspaceContextValue>(() => ({
    ...state,
    save: async input => {
      if (!state.profile) return null;
      try {
        const item = await saveRecord(state.profile, input);
        await state.refresh(state.profile);
        if (item.syncState === "pending") state.setNotice({ kind: "info", text: "Saved on this device. It will sync automatically when online." });
        if (item.syncState === "conflict") state.setNotice({ kind: "error", text: "This item changed on another device. Choose which version to keep." });
        return item;
      } catch (error) {
        await state.refresh(state.profile);
        state.setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not save." });
        return null;
      }
    },
    remove: async item => {
      if (!state.profile) return;
      await removeRecord(state.profile, item);
      await state.refresh(state.profile);
    },
    resolve: async (item, choice) => {
      if (!state.profile) return;
      await resolveConflict(state.profile, item, choice);
      await state.refresh(state.profile);
    },
    refresh: () => state.refresh(state.profile)
  }), [state]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("WorkspaceProvider is missing.");
  return value;
}
