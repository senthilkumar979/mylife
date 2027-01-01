"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Group } from "@/components/ui/Group";
import { Segmented } from "@/components/ui/Segmented";
import { SettingsData } from "@/features/settings/SettingsData";
import { FinanceCategoriesSettings } from "@/features/settings/FinanceCategoriesSettings";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { callCloud, deviceLabel } from "@/lib/firebase/call";
import { getFirebaseMessaging } from "@/lib/firebase/config";
import { localDb } from "@/lib/local/db";
import { applyTheme, type ThemePreference } from "@/lib/theme";

export function SettingsView() {
  const { setNotice } = useWorkspace();
  const [theme, setThemeState] = useState<ThemePreference>("system");
  const [scriptToken, setScriptToken] = useState("");

  useEffect(() => {
    void localDb.preferences.get("theme").then(row => {
      if (row?.value === "light" || row?.value === "dark" || row?.value === "system") setThemeState(row.value);
    });
  }, []);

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

  async function setTheme(next: ThemePreference) {
    setThemeState(next);
    await localDb.preferences.put({ id: "theme", value: next });
    applyTheme(next);
  }

  return (
    <>
      <PageHeader eyebrow="Your space" title="Settings" />
      <Group title="Appearance" tone="indigo">
        <div className="pad-block">
          <Segmented label="Theme" value={theme} onChange={value => void setTheme(value)} options={[{ id: "system", label: "System" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" }]} />
        </div>
      </Group>
      <Group title="Notifications" tone="fern">
        <button className="row" type="button" onClick={() => void enableNotifications()}><div className="row-main"><div className="row-title">Enable this device</div><div className="row-meta">Allow reminder alerts in this browser</div></div></button>
      </Group>
      <FinanceCategoriesSettings />
      <SettingsData />
      <Group title="Scriptable widget" tone="sage">
        <button className="row" type="button" onClick={() => void callCloud<{ token: string }>("createScriptableToken").then(result => { setScriptToken(result.token); setNotice({ kind: "success", text: "Scriptable token created. Copy it now; it is shown only once." }); }).catch(error => setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not create token." }))}>
          <div className="row-main"><div className="row-title">Create token</div><div className="row-meta">Shown once. Keep it private.</div></div>
        </button>
        {scriptToken ? <div className="row"><code className="row-main">{scriptToken}</code><button className="text-button" type="button" onClick={() => void callCloud("revokeScriptableToken", { token: scriptToken }).then(() => setScriptToken(""))}>Revoke</button></div> : null}
      </Group>
      <p className="muted small settings-note">If this browser loses anonymous storage, this device cannot recover the cloud identity automatically. Pair again from another signed-in device, or contact the family owner. Email linking is not enabled.</p>
    </>
  );
}
