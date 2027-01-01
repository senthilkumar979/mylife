"use client";

import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { Segmented } from "@/components/ui/Segmented";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { callCloud, deviceLabel } from "@/lib/firebase/call";
import { getFirestoreDb } from "@/lib/firebase/config";
import type { DeviceRegistration } from "@/types/domain";

export function FamilyView() {
  const { profile, setNotice } = useWorkspace();
  const confirm = useConfirm();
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
    if (!await confirm("Revoke this device?")) return;
    try {
      await callCloud("revokeDevice", { deviceId });
      await loadDevices();
      setNotice({ kind: "success", text: "Device access revoked." });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not revoke device." });
    }
  }

  async function leaveFamily() {
    if (!await confirm("Leave this family on this device? Local data on this browser will stay until you clear it.")) return;
    try {
      await callCloud("leaveFamily", { deviceLabel: deviceLabel() });
      window.location.assign("/");
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not leave family." });
    }
  }

  return (
    <div className="module-page module-page--family">
      <PageHeader eyebrow="Shared space" title="Family" status="Pair another device, or invite one family member." />
      <Group title="Pairing" tone="plum">
        <div className="form-stack pad-block">
          <Segmented label="Pairing purpose" value={purpose} onChange={setPurpose} options={[{ id: "member", label: "Family" }, { id: "device", label: "My device" }]} />
          <button className="primary-button wide" type="button" onClick={() => void generateCode()}>Generate code</button>
          {invite ? <div className="row check-row"><strong className="pair-code">{invite}</strong><button className="text-button" type="button" onClick={() => void navigator.clipboard.writeText(invite)}>Copy</button></div> : null}
        </div>
      </Group>
      <Group title="Devices" tone="indigo">
        {devices.length === 0 ? <EmptyState title="No devices listed yet" /> : devices.map(item => (
          <div className="row" key={item.id}>
            <div className="row-main"><div className="row-title">{item.label}</div><div className="row-meta">{item.memberId === profile?.memberId ? "Your device" : "Family device"}</div></div>
            <button className="text-button" type="button" onClick={() => void revoke(item.id)}>Revoke</button>
          </div>
        ))}
      </Group>
      <button className="danger-button wide" type="button" onClick={() => void leaveFamily()}>Leave family on this device</button>
    </div>
  );
}
