import { createHash, randomInt } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

if (!getApps().length) initializeApp();
export const db = getFirestore();
export type Purpose = "device" | "member";
export interface Profile { memberId: string; familyId: string; role: "owner" | "member"; displayName: string }

export function uidOf(req: { auth?: { uid: string } | null }): string {
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "Restore your MyLife session first.");
  return req.auth.uid;
}

export function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function cleanCode(value: unknown): string {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", "Enter a pairing code.");
  const code = value.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new HttpsError("invalid-argument", "Pairing codes contain eight letters or numbers.");
  return code;
}

export async function getProfile(uid: string): Promise<Profile> {
  const snap = await db.doc(`users/${uid}`).get();
  if (!snap.exists) throw new HttpsError("failed-precondition", "This device is not paired yet.");
  return snap.data() as Profile;
}

export function newCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

export async function assertRedeemAllowed(uid: string): Promise<void> {
  const ref = db.doc(`pairingAttempts/${uid}`);
  const snap = await ref.get();
  const windowStart = Number(snap.get("windowStart") ?? 0);
  const count = Number(snap.get("count") ?? 0);
  if (Date.now() - windowStart < 10 * 60_000 && count >= 8) {
    throw new HttpsError("resource-exhausted", "Too many pairing attempts. Wait a few minutes and try again.");
  }
}

export async function recordRedeemAttempt(uid: string, failed: boolean): Promise<void> {
  const ref = db.doc(`pairingAttempts/${uid}`);
  const snap = await ref.get();
  const windowStart = Number(snap.get("windowStart") ?? 0);
  const fresh = Date.now() - windowStart >= 10 * 60_000;
  await ref.set({ windowStart: fresh ? Date.now() : windowStart || Date.now(), count: failed ? (fresh ? 1 : Number(snap.get("count") ?? 0) + 1) : 0 });
}
