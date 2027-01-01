"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/config";
import { flushPending, countPending } from "@/lib/sync/flush";
import { loadLocalRecords, subscribeToRecords } from "@/lib/sync/records";
import { bootWorkspace } from "@/features/workspace/bootWorkspace";
import type { FamilyReminder, Notice, UserProfile } from "@/types/domain";
import type { LocalRecord } from "@/lib/local/db";

export function useWorkspaceState() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);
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
    let active = true;
    let hasCachedWorkspace = false;
    setBooting(true);
    setBootError(null);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    setOnline(navigator.onLine);
    let stop: (() => void) | undefined;
    let stopReminders: (() => void) | undefined;
    void (async () => {
      try {
        const boot = await bootWorkspace((cachedProfile, cachedRecords) => {
          hasCachedWorkspace = true;
          if (!active) return;
          setProfile(cachedProfile);
          setRecords(cachedRecords);
          setBooting(false);
        });
        if (!active) return;
        if (boot.profile) {
          setProfile(boot.profile);
          setRecords(boot.records);
          stop = subscribeToRecords(boot.profile, next => { setRecords(next); void countPending(boot.profile!.familyId).then(setPendingCount); }, () => {
            setNotice({ kind: "info", text: "Offline: showing this device's saved data. Sync will resume when connected." });
          });
          const pendingReminders = query(
            collection(getFirestoreDb(), `families/${boot.profile.familyId}/reminders`),
            where("status", "==", "pending")
          );
          stopReminders = onSnapshot(pendingReminders, snap => {
            setReminders(snap.docs.map(item => {
              const data = item.data();
              const due = data.dueAt && typeof data.dueAt.toMillis === "function" ? data.dueAt.toMillis() : Number(data.dueAtMs ?? 0);
              return { id: item.id, title: String(data.title ?? "Reminder"), body: String(data.body ?? ""), dueAtMs: due, status: data.status === "sent" || data.status === "cancelled" ? data.status : "pending", recurrence: data.recurrence, createdBy: String(data.createdBy ?? "") };
            }));
          });
          setBootError(null);
          setBooting(false);
          void countPending(boot.profile.familyId).then(count => { if (active) setPendingCount(count); });
        } else if (boot.error) {
          setBootError(boot.error);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to start MyLife.";
        if (hasCachedWorkspace) setNotice({ kind: "info", text: `Using this device's saved data. ${message}` });
        else setBootError(message);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
      stop?.();
      stopReminders?.();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [bootAttempt]);

  useEffect(() => {
    if (profile && online) void flushPending(profile).then(() => refresh(profile));
    // Refresh is recreated each render; family identity is the meaningful trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, online]);

  return { profile, setProfile, booting, bootError, retryBoot: () => setBootAttempt(attempt => attempt + 1), records, setRecords, reminders, notice, setNotice, online, pendingCount, scope, setScope, refresh };
}
