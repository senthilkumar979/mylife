import { isoNow } from "@/lib/dates";
import type { RecordInput } from "@/lib/sync/recordConvert";
import type { PortableCollection } from "@/lib/records/query";

export function portableInput(collection: PortableCollection, value: Record<string, unknown>, scope: "personal" | "family" = "personal"): RecordInput {
  const id = String(value.id ?? crypto.randomUUID());
  return { id, kind: "portable", scope, data: { collection, value: { ...value, id, updatedAt: value.updatedAt ?? isoNow() } } };
}
