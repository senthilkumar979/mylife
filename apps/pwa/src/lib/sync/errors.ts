export type SyncFailureKind = "offline" | "permission" | "conflict" | "unknown";

export interface SyncFailure {
  kind: SyncFailureKind;
  message: string;
}

export function classifySyncError(error: unknown): SyncFailure {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
  const message = error instanceof Error ? error.message : "Sync failed.";
  if (code.includes("permission-denied") || /permission/i.test(message)) {
    return { kind: "permission", message: "You do not have permission to sync this change." };
  }
  if (code.includes("unavailable") || code.includes("network") || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return { kind: "offline", message: "Saved on this device. Sync will resume when you are back online." };
  }
  return { kind: "unknown", message };
}
