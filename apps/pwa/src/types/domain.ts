export type DataScope = "personal" | "family";
export type Priority = "low" | "normal" | "high";
export type Recurrence = "none" | "daily" | "weekly" | "custom";

export interface UserProfile {
  memberId: string;
  familyId: string;
  role: "owner" | "member";
  displayName: string;
}

export interface MemberProfile {
  id: string;
  displayName: string;
  role: "owner" | "member";
  createdAt: string;
}

export interface DeviceRegistration {
  id: string;
  memberId: string;
  label: string;
  platform: string;
  lastSeenAt?: string;
}

export interface FamilyReminder {
  id: string;
  title: string;
  body: string;
  dueAtMs: number;
  status: "pending" | "sent" | "cancelled";
  recurrence?: Recurrence;
  createdBy: string;
}

export interface SyncEnvelope<T extends Record<string, unknown>> {
  id: string;
  ownerId: string;
  scope: DataScope;
  familyId?: string;
  version: number;
  updatedAt: string;
  deletedAt?: string;
  data: T;
}

export type NoticeKind = "success" | "error" | "info";
export interface Notice {
  kind: NoticeKind;
  text: string;
}
