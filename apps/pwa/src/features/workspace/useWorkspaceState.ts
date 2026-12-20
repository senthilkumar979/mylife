"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/config";
import { flushPending, countPending } from "@/lib/sync/flush";
import { loadLocalRecords, subscribeToRecords } from "@/lib/sync/records";
import { bootWorkspace } from "@/features/workspace/bootWorkspace";
import type { FamilyReminder, Notice, UserProfile } from "@/types/domain";
import type { LocalRecord } from "@/lib/local/db";

export function useWorkspaceState() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [reminders, setReminders] = useState<FamilyReminder[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [scope, setScope] = useState<"personal" | "family">("personal");

  const refresh = async (next = profile) => {
    if (!next) return;
    setRecords((await loadLocalRecords(next)).filter(item => !item.deletedAt));
    setPendingCount(await countPending(next.familyId));
  };

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    setOnline(navigator.onLine);
    let stop: (() => void) | undefined;
    let stopReminders: (() => void) | undefined;
    void (async () => {
      try {
        const boot = await bootWorkspace();
        if (boot.error) setNotice({ kind: "error", text: boot.error });
        if (boot.profile) {
          setProfile(boot.profile);
          setRecords(boot.records);
          stop = subscribeToRecords(boot.profile, next => { setRecords(next); void countPending(boot.profile!.familyId).then(setPendingCount); }, () => {
            setNotice({ kind: "info", text: "Offline: showing this device's saved data. Sync will resume when connected." });
          });
          stopReminders = onSnapshot(collection(getFirestoreDb(), `families/${boot.profile.familyId}/reminders`), snap => {
            setReminders(snap.docs.map(item => {
              const data = item.data();
              const due = data.dueAt && typeof data.dueAt.toMillis === "function" ? data.dueAt.toMillis() : Number(data.dueAtMs ?? 0);
              return { id: item.id, title: String(data.title ?? "Reminder"), body: String(data.body ?? ""), dueAtMs: due, status: data.status === "sent" || data.status === "cancelled" ? data.status : "pending", recurrence: data.recurrence, createdBy: String(data.createdBy ?? "") };
            }));
          });
          if (navigator.onLine) await flushPending(boot.profile);
          setPendingCount(await countPending(boot.profile.familyId));
        }
      } catch (error) {
        setNotice({ kind: "error", text: error instanceof Error ? error.message : "Unable to start MyLife." });
      } finally {
        setBooting(false);
      }
    })();
    return () => {
      stop?.();
      stopReminders?.();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (profile && online) void flushPending(profile).then(() => refresh(profile));
    // Refresh is recreated each render; family identity is the meaningful trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, online]);

  return { profile, setProfile, booting, records, setRecords, reminders, notice, setNotice, online, pendingCount, scope, setScope, refresh };
}
