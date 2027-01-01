"use client";

import { useState } from "react";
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
      <div className="onboarding-inner">
        <div className="brand"><span className="brand-mark">M</span><span className="brand-copy"><span className="brand-name">MyLife</span><span className="brand-meta">A warm place for your day</span></span></div>
        <p className="eyebrow">Welcome</p>
        <h1 className="large-title">Start with your name</h1>
        <p className="onboarding-copy">Create a private family space on this device, or pair with a code from a device you already use.</p>
        <div className="form-stack">
          <label>Your name<input value={name} onChange={event => setName(event.target.value)} placeholder="Name" autoComplete="name" /></label>
          <button className="primary-button wide capture-cta" type="button" disabled={busy || !name.trim()} onClick={() => void createFamily()}>Create family</button>
          <div className="or">or pair this device</div>
          <label>Pairing code<input value={pairCode} onChange={event => setPairCode(event.target.value.toUpperCase())} placeholder="ABCD2345" maxLength={8} autoCapitalize="characters" /></label>
          <button className="secondary-button wide" type="button" disabled={busy || pairCode.length !== 8} onClick={() => void joinFamily()}>Pair device</button>
        </div>
        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}
      </div>
    </main>
  );
}
