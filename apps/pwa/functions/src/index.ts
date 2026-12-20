import { createHash, randomBytes, randomInt } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { setGlobalOptions } from "firebase-functions/v2";

initializeApp();
setGlobalOptions({ region: "europe-west1", maxInstances: 10 });
const db = getFirestore();

type PairingPurpose = "device" | "member";
interface UserProfile { memberId: string; familyId: string; role: "owner" | "member"; displayName: string; }

function requireUid(request: { auth?: { uid: string } | null }): string {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Open MyLife again to restore your session.");
  return request.auth.uid;
}
function hash(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function normalizeCode(value: unknown): string {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", "Enter a valid pairing code.");
  const code = value.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) throw new HttpsError("invalid-argument", "Pairing codes contain eight letters or numbers.");
  return code;
}
async function profileFor(uid: string): Promise<UserProfile> {
  const snapshot = await db.doc(`users/${uid}`).get();
  if (!snapshot.exists) throw new HttpsError("failed-precondition", "This device is not paired yet. Create a family or enter a pairing code.");
  return snapshot.data() as UserProfile;
}
function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

export const createFamily = onCall(async request => {
  const uid = requireUid(request);
  const displayName = typeof request.data?.displayName === "string" ? request.data.displayName.trim().slice(0, 60) : "";
  const deviceLabel = typeof request.data?.deviceLabel === "string" ? request.data.deviceLabel.trim().slice(0, 80) : "My device";
  if (!displayName) throw new HttpsError("invalid-argument", "Enter your name.");
  const userRef = db.doc(`users/${uid}`);
  if ((await userRef.get()).exists) throw new HttpsError("already-exists", "This device already belongs to a MyLife member.");
  const familyRef = db.collection("families").doc();
  const memberRef = familyRef.collection("members").doc(uid);
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async tx => {
    tx.create(familyRef, { name: "MyLife family", createdAt: now, createdBy: uid, memberCount: 1 });
    tx.create(memberRef, { displayName, role: "owner", createdAt: now, status: "active" });
    tx.create(userRef, { memberId: uid, familyId: familyRef.id, role: "owner", displayName, createdAt: now });
    tx.set(familyRef.collection("devices").doc(uid), { memberId: uid, label: deviceLabel, platform: "web", createdAt: now, lastSeenAt: now });
  });
  return { memberId: uid, familyId: familyRef.id, role: "owner", displayName };
});

export const createPairingCode = onCall(async request => {
  const uid = requireUid(request);
  const profile = await profileFor(uid);
  const purpose = request.data?.purpose as PairingPurpose;
  if (purpose !== "device" && purpose !== "member") throw new HttpsError("invalid-argument", "Pairing purpose must be device or member.");
  const code = randomCode();
  const expiresAt = Timestamp.fromMillis(Date.now() + 10 * 60 * 1000);
  const ref = db.collection("pairingCodes").doc(hash(code));
  await ref.create({
    familyId: profile.familyId,
    memberId: purpose === "device" ? profile.memberId : null,
    purpose,
    createdBy: uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt,
    consumedAt: null
  });
  return { code, purpose, expiresAt: expiresAt.toDate().toISOString() };
});

export const redeemPairingCode = onCall(async request => {
  const uid = requireUid(request);
  const code = normalizeCode(request.data?.code);
  const displayName = typeof request.data?.displayName === "string" ? request.data.displayName.trim().slice(0, 60) : "";
  const deviceLabel = typeof request.data?.deviceLabel === "string" ? request.data.deviceLabel.trim().slice(0, 80) : "My device";
  const userRef = db.doc(`users/${uid}`);
  const codeRef = db.doc(`pairingCodes/${hash(code)}`);
  let result: { memberId: string; familyId: string; role: "owner" | "member"; displayName: string } | undefined;
  await db.runTransaction(async tx => {
    const [userSnap, codeSnap] = await Promise.all([tx.get(userRef), tx.get(codeRef)]);
    if (userSnap.exists) throw new HttpsError("already-exists", "This device is already paired.");
    if (!codeSnap.exists) throw new HttpsError("not-found", "Pairing code not found.");
    const invite = codeSnap.data()!;
    if (invite.consumedAt) throw new HttpsError("failed-precondition", "This pairing code has already been used.");
    if (!(invite.expiresAt as Timestamp).toDate() || (invite.expiresAt as Timestamp).toMillis() <= Date.now()) {
      throw new HttpsError("deadline-exceeded", "This pairing code has expired. Generate a new one.");
    }
    const familyId = String(invite.familyId);
    const familyRef = db.doc(`families/${familyId}`);
    const memberId = invite.purpose === "device" ? String(invite.memberId) : uid;
    const memberRef = familyRef.collection("members").doc(memberId);
    const memberSnap = await tx.get(memberRef);
    if (invite.purpose === "device" && !memberSnap.exists) throw new HttpsError("not-found", "The member for this device code no longer exists.");
    const name = invite.purpose === "device" ? String(memberSnap.data()?.displayName ?? "MyLife member") : (displayName || "Family member");
    const role = invite.purpose === "device" ? (memberSnap.data()?.role === "owner" ? "owner" : "member") : "member";
    if (invite.purpose === "member") {
      tx.create(memberRef, { displayName: name, role, createdAt: FieldValue.serverTimestamp(), status: "active" });
      tx.update(familyRef, { memberCount: FieldValue.increment(1) });
    }
    tx.create(userRef, { memberId, familyId, role, displayName: name, createdAt: FieldValue.serverTimestamp() });
    tx.set(familyRef.collection("devices").doc(uid), { memberId, label: deviceLabel, platform: "web", createdAt: FieldValue.serverTimestamp(), lastSeenAt: FieldValue.serverTimestamp() });
    tx.update(codeRef, { consumedAt: FieldValue.serverTimestamp(), consumedBy: uid });
    result = { memberId, familyId, role, displayName: name };
  });
  return result!;
});

export const registerPushToken = onCall(async request => {
  const uid = requireUid(request);
  const profile = await profileFor(uid);
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (token.length < 40 || token.length > 4096) throw new HttpsError("invalid-argument", "Invalid push token.");
  const label = typeof request.data?.deviceLabel === "string" ? request.data.deviceLabel.slice(0, 80) : "Web device";
  await db.doc(`families/${profile.familyId}/devices/${uid}`).set({
    memberId: profile.memberId, label, platform: "web", pushToken: token, lastSeenAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { registered: true };
});

export const scheduleReminder = onCall(async request => {
  const uid = requireUid(request);
  const profile = await profileFor(uid);
  const title = typeof request.data?.title === "string" ? request.data.title.trim().slice(0, 100) : "";
  const body = typeof request.data?.body === "string" ? request.data.body.trim().slice(0, 240) : "";
  const dueAtMs = Number(request.data?.dueAtMs);
  if (!title || !Number.isFinite(dueAtMs) || dueAtMs < Date.now() - 60_000 || dueAtMs > Date.now() + 365 * 86400_000) {
    throw new HttpsError("invalid-argument", "Provide a title and a future reminder time within one year.");
  }
  const ref = db.collection("families").doc(profile.familyId).collection("reminders").doc();
  await ref.create({ title, body, dueAt: Timestamp.fromMillis(dueAtMs), createdBy: profile.memberId, status: "pending", createdAt: FieldValue.serverTimestamp() });
  return { reminderId: ref.id };
});

export const dispatchDueReminders = onSchedule("every 1 minutes", async () => {
  const now = Timestamp.now();
  const due = await db.collectionGroup("reminders").where("status", "==", "pending").where("dueAt", "<=", now).limit(100).get();
  for (const reminder of due.docs) {
    const familyId = reminder.ref.parent.parent?.id;
    if (!familyId) continue;
    const devices = await db.collection("families").doc(familyId).collection("devices").get();
    const tokens = devices.docs.map(doc => doc.get("pushToken")).filter((value): value is string => typeof value === "string" && value.length > 0);
    if (tokens.length) {
      await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: String(reminder.get("title") ?? "MyLife"), body: String(reminder.get("body") ?? "A reminder is due.") },
        webpush: { fcmOptions: { link: "/" }, notification: { icon: "/icons/icon-192.png", badge: "/icons/badge-72.png" } }
      });
    }
    await reminder.ref.update({ status: "sent", sentAt: FieldValue.serverTimestamp(), deliveredTo: tokens.length });
  }
});

export const createScriptableToken = onCall(async request => {
  const uid = requireUid(request);
  const profile = await profileFor(uid);
  const token = randomBytes(32).toString("base64url");
  await db.doc(`widgetTokens/${hash(token)}`).create({
    memberId: profile.memberId, familyId: profile.familyId,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 90 * 86400_000),
    revokedAt: null
  });
  return { token, expiresInDays: 90 };
});

export const revokeScriptableToken = onCall(async request => {
  const uid = requireUid(request);
  const profile = await profileFor(uid);
  const token = typeof request.data?.token === "string" ? request.data.token : "";
  if (!token) throw new HttpsError("invalid-argument", "Token is required.");
  const ref = db.doc(`widgetTokens/${hash(token)}`);
  const snap = await ref.get();
  if (!snap.exists || snap.get("memberId") !== profile.memberId) throw new HttpsError("not-found", "Token not found.");
  await ref.update({ revokedAt: FieldValue.serverTimestamp() });
  return { revoked: true };
});

export const scriptableRead = onRequest(async (req, res) => {
  if (req.method !== "GET") { res.status(405).send("Method not allowed"); return; }
  const header = req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token.length > 256) { res.status(401).json({ error: "unauthorized" }); return; }
  const tokenSnap = await db.doc(`widgetTokens/${hash(token)}`).get();
  if (!tokenSnap.exists || tokenSnap.get("revokedAt") || tokenSnap.get("expiresAt").toMillis() <= Date.now()) {
    res.status(401).json({ error: "invalid_token" }); return;
  }
  const memberId = String(tokenSnap.get("memberId"));
  const familyId = String(tokenSnap.get("familyId"));
  const [personal, family] = await Promise.all([
    db.collection("members").doc(memberId).collection("records").where("deletedAt", "==", null).limit(100).get(),
    db.collection("families").doc(familyId).collection("records").where("deletedAt", "==", null).limit(100).get()
  ]);
  const items = [...personal.docs, ...family.docs].map(doc => ({ id: doc.id, ...doc.data() }));
  res.set("Cache-Control", "no-store").status(200).json({ generatedAt: new Date().toISOString(), routines: items.filter(x => x.kind === "routine"), tasks: items.filter(x => x.kind === "task"), captures: items.filter(x => x.kind === "capture") });
});