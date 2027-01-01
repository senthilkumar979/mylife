"use client";

import { useState } from "react";
import { Group } from "@/components/ui/Group";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { todayLocalDate } from "@/lib/dates";
import { createPortableExport, previewPortableExport, importPortableExport } from "@/lib/portable/export";

export function SettingsData() {
  const { profile, save, refresh, setNotice } = useWorkspace();
  const confirm = useConfirm();
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<unknown>(null);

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
    if (!await confirm("Import this file? Duplicate IDs will be skipped. Existing records stay.")) return;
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

  return (
    <Group title="Your data" tone="steel">
      <button className="row" type="button" onClick={() => void exportData()}><div className="row-main"><div className="row-title">Export JSON</div><div className="row-meta">Download a portable copy of this device’s records</div></div></button>
      <label className="row"><div className="row-main"><div className="row-title">Import JSON</div><div className="row-meta">Preview first. Duplicate IDs are skipped.</div></div><input type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void chooseFile(file); event.currentTarget.value = ""; }} /></label>
      {preview ? <div className="row"><p className="small">{preview}</p><button className="primary-button" type="button" onClick={() => void confirmImport()}>Confirm import</button></div> : null}
    </Group>
  );
}
