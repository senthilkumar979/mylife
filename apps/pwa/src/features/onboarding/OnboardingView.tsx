"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { callCloud, deviceLabel } from "@/lib/firebase/call";
import { getFirebaseAuth } from "@/lib/firebase/config";
import { localDb } from "@/lib/local/db";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import type { UserProfile } from "@/types/domain";

export function OnboardingView() {
  const { notice, setNotice } = useWorkspace();
  const [name, setName] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function persist(profile: UserProfile) {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (uid) await localDb.profiles.put({ id: uid, ...profile });
    window.location.assign("/today");
  }

  async function createFamily() {
    setBusy(true);
    try {
      const profile = await callCloud<UserProfile>("createFamily", { displayName: name, deviceLabel: deviceLabel() });
      await persist(profile);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not create family." });
    } finally {
      setBusy(false);
    }
  }

  async function joinFamily() {
    setBusy(true);
    try {
      const profile = await callCloud<UserProfile>("redeemPairingCode", { code: pairCode, displayName: name, deviceLabel: deviceLabel() });
      await persist(profile);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not redeem code." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="onboarding">
      <div className="brand"><div className="brand-mark"><Sparkles size={18} /></div>MyLife</div>
      <div className="onboarding-card">
        <div className="eyebrow">Your personal space</div>
        <h1 className="page-title">One life. All your devices.</h1>
        <p className="muted">Create your family space on the first device, then pair your other devices and invite one family member.</p>
        <label>Your display name<input value={name} onChange={event => setName(event.target.value)} placeholder="Name" /></label>
        <button className="primary-button wide" disabled={busy || !name.trim()} onClick={() => void createFamily()}>Create family workspace</button>
        <div className="or">or pair this device</div>
        <label>8-character pairing code<input value={pairCode} onChange={event => setPairCode(event.target.value.toUpperCase())} placeholder="ABCD2345" maxLength={8} /></label>
        <button className="secondary-button wide" disabled={busy || pairCode.length !== 8} onClick={() => void joinFamily()}>Pair device / join family</button>
        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}
      </div>
    </main>
  );
}
