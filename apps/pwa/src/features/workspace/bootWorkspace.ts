import { doc, getDoc } from "firebase/firestore";
import { ensureAnonymousIdentity } from "@/lib/firebase/identity";
import { getFirestoreDb } from "@/lib/firebase/config";
import { localDb } from "@/lib/local/db";
import { withTimeout } from "@/lib/withTimeout";
import { loadLocalRecords } from "@/lib/sync/records";
import type { UserProfile } from "@/types/domain";
import type { LocalRecord } from "@/lib/local/db";

export async function bootWorkspace(onCachedWorkspace?: (profile: UserProfile, records: LocalRecord[]) => void): Promise<{ profile: UserProfile | null; records: LocalRecord[]; error?: string }> {
  const user = await ensureAnonymousIdentity();
  if (!user) return { profile: null, records: [] };
  let profile: UserProfile | null = null;
  let records: LocalRecord[] = [];
  const cached = await localDb.profiles.get(user.uid);
  if (cached) {
    profile = { memberId: cached.memberId, familyId: cached.familyId, role: cached.role, displayName: cached.displayName };
    records = (await loadLocalRecords(profile)).filter(item => !item.deletedAt);
    onCachedWorkspace?.(profile, records);
  }
  try {
    const snap = await withTimeout(getDoc(doc(getFirestoreDb(), "users", user.uid)), 8000, "Timed out loading your MyLife profile.");
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
      await localDb.profiles.put({ id: user.uid, ...profile });
    }
  } catch {
    if (!profile) {
      return { profile: null, records: [], error: "Could not load your cloud profile. Check the connection, then reload." };
    }
  }
  if (!profile) {
    if (cached) profile = { memberId: cached.memberId, familyId: cached.familyId, role: cached.role, displayName: cached.displayName };
  }
  if (!profile) return { profile: null, records: [] };
  if (!cached || cached.familyId !== profile.familyId) {
    records = (await loadLocalRecords(profile)).filter(item => !item.deletedAt);
  }
  return { profile, records };
}
