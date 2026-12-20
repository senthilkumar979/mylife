"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { callCloud, deviceLabel } from "@/lib/firebase/call";
import { getFirebaseMessaging } from "@/lib/firebase/config";
import { todayLocalDate } from "@/lib/dates";
import { localDb } from "@/lib/local/db";
import { createPortableExport, previewPortableExport, importPortableExport } from "@/lib/portable/export";
import { applyTheme, type ThemePreference } from "@/lib/theme";

export function SettingsView() {
  const { profile, save, refresh, setNotice } = useWorkspace();
  const [scriptToken, setScriptToken] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<unknown>(null);

  async function enableNotifications() {
    try {
      if (!("Notification" in window)) throw new Error("Notifications are not supported in this browser.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const messaging = await getFirebaseMessaging();
      if (!messaging) throw new Error("Firebase Messaging is not supported here.");
      const registration = await navigator.serviceWorker.ready;
      const token = await (await import("firebase/messaging")).getToken(messaging, { vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
      if (!token) throw new Error("Could not register this device for notifications.");
      await callCloud("registerPushToken", { token, deviceLabel: deviceLabel() });
      setNotice({ kind: "success", text: "Notifications enabled for this device." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Unable to enable notifications." });
    }
  }

  async function exportData() {
    const data = await createPortableExport();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mylife-pwa-export-${todayLocalDate()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function chooseFile(file: File) {
    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const summary = previewPortableExport(raw);
      setPendingFile(raw);
      setPreview(`Ready to import ${summary.count} records across ${summary.collections} collections. Existing IDs will be skipped.`);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Import preview failed." });
    }
  }

  async function confirmImport() {
    if (!profile || !pendingFile) return;
    if (!window.confirm("Import this file? Duplicate IDs will be skipped. Existing records stay.")) return;
    try {
      const count = await importPortableExport(pendingFile, input => save({ ...input, scope: "personal" }), { skipExisting: true });
      await refresh();
      setPreview(null);
      setPendingFile(null);
      setNotice({ kind: "success", text: `Imported ${count} records.` });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Import failed." });
    }
  }

  async function setTheme(theme: ThemePreference) {
    await localDb.preferences.put({ id: "theme", value: theme });
    applyTheme(theme);
  }

  return (
    <>
      <PageHeader eyebrow="Preferences" title="Settings and portability." />
      <section className="panel panel-pad stack">
        <div className="filters">
          <button className="secondary-button" onClick={() => void setTheme("system")}>System theme</button>
          <button className="secondary-button" onClick={() => void setTheme("light")}>Light</button>
          <button className="secondary-button" onClick={() => void setTheme("dark")}>Dark</button>
        </div>
        <button className="secondary-button wide" onClick={() => void enableNotifications()}>Enable this device&apos;s notifications</button>
        <button className="secondary-button wide" onClick={() => void exportData()}>Export JSON</button>
        <label className="secondary-button wide">Choose import file<input type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void chooseFile(file); event.currentTarget.value = ""; }} /></label>
        {preview ? <><p className="small">{preview}</p><button className="primary-button" onClick={() => void confirmImport()}>Confirm import</button></> : null}
        <button className="secondary-button wide" onClick={() => void callCloud<{ token: string }>("createScriptableToken").then(result => { setScriptToken(result.token); setNotice({ kind: "success", text: "Scriptable token created. Copy it now; it is shown only once." }); }).catch(error => setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not create token." }))}>Create Scriptable widget token</button>
        {scriptToken ? <div className="row"><code>{scriptToken}</code><button className="secondary-button" onClick={() => void callCloud("revokeScriptableToken", { token: scriptToken }).then(() => setScriptToken(""))}>Revoke</button></div> : null}
        <p className="muted small">If this browser loses anonymous storage, this device cannot recover the cloud identity automatically. Pair again from another signed-in device, or contact the family owner. Email linking is not enabled.</p>
      </section>
    </>
  );
}
