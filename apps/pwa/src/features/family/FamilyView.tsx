"use client";

import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { callCloud, deviceLabel } from "@/lib/firebase/call";
import { getFirestoreDb } from "@/lib/firebase/config";
import type { DeviceRegistration } from "@/types/domain";

export function FamilyView() {
  const { profile, setNotice } = useWorkspace();
  const [purpose, setPurpose] = useState<"member" | "device">("member");
  const [invite, setInvite] = useState("");
  const [devices, setDevices] = useState<DeviceRegistration[]>([]);

  async function loadDevices() {
    if (!profile) return;
    const snap = await getDocs(collection(getFirestoreDb(), `families/${profile.familyId}/devices`));
    setDevices(snap.docs.map(item => ({ id: item.id, memberId: String(item.get("memberId") ?? ""), label: String(item.get("label") ?? "Device"), platform: String(item.get("platform") ?? "web") })));
  }

  useEffect(() => {
    void loadDevices().catch(() => setNotice({ kind: "error", text: "Could not load family devices." }));
    // Load once per family membership change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.familyId]);

  async function generateCode() {
    try {
      const result = await callCloud<{ code: string; expiresAt: string }>("createPairingCode", { purpose });
      setInvite(result.code);
      setNotice({ kind: "success", text: `Code expires at ${new Date(result.expiresAt).toLocaleTimeString()}.` });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not create code." });
    }
  }

  async function revoke(deviceId: string) {
    try {
      await callCloud("revokeDevice", { deviceId });
      await loadDevices();
      setNotice({ kind: "success", text: "Device access revoked." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not revoke device." });
    }
  }

  async function leaveFamily() {
    if (!window.confirm("Leave this family on this device? Local data on this browser will stay until you clear it.")) return;
    try {
      await callCloud("leaveFamily", { deviceLabel: deviceLabel() });
      window.location.assign("/");
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not leave family." });
    }
  }

  return (
    <>
      <PageHeader eyebrow="Household" title="Family and devices." />
      <section className="panel panel-pad">
        <p className="muted small">Pair another device to your profile, or invite your family member.</p>
        <select value={purpose} onChange={event => setPurpose(event.target.value as "member" | "device")} aria-label="Pairing purpose">
          <option value="member">Invite family member</option>
          <option value="device">Pair my other device</option>
        </select>
        <button className="secondary-button wide" onClick={() => void generateCode()}>Generate pairing code</button>
        {invite ? <div className="row" style={{ marginTop: 12 }}><strong style={{ letterSpacing: 3 }}>{invite}</strong><button className="secondary-button" onClick={() => void navigator.clipboard.writeText(invite)}>Copy</button></div> : null}
        <h2 className="section-title" style={{ marginTop: 24 }}>Devices</h2>
        {devices.length === 0 ? <EmptyState title="No devices listed yet." /> : (
          <div className="list">{devices.map(item => (
            <div className="row" key={item.id}>
              <div className="row-main"><div className="row-title">{item.label}</div><div className="row-meta">{item.memberId === profile?.memberId ? "Your device" : "Family device"}</div></div>
              <button className="secondary-button" onClick={() => void revoke(item.id)}>Revoke</button>
            </div>
          ))}</div>
        )}
        <button className="danger-button wide" style={{ marginTop: 16 }} onClick={() => void leaveFamily()}>Leave family on this device</button>
      </section>
    </>
  );
}
