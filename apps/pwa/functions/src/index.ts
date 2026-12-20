import { randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { setGlobalOptions } from "firebase-functions/v2";
import { assertRedeemAllowed, cleanCode, db, digest, getProfile, newCode, recordRedeemAttempt, uidOf, type Profile, type Purpose } from "./helpers.js";

setGlobalOptions({ region: "europe-west1", maxInstances: 10 });

export const createFamily = onCall(async req => {
  const uid = uidOf(req);
  const displayName = typeof req.data?.displayName === "string" ? req.data.displayName.trim().slice(0, 60) : "";
  const deviceLabel = typeof req.data?.deviceLabel === "string" ? req.data.deviceLabel.trim().slice(0, 80) : "Web device";
  if (!displayName) throw new HttpsError("invalid-argument", "Enter your display name.");
  const userRef = db.doc(`users/${uid}`);
  if ((await userRef.get()).exists) throw new HttpsError("already-exists", "This browser is already paired.");
  const family = db.collection("families").doc();
  const member = family.collection("members").doc(uid);
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async tx => {
    tx.create(family, { name: "MyLife family", createdAt: now, createdBy: uid, memberCount: 1 });
    tx.create(member, { displayName, role: "owner", createdAt: now, status: "active" });
    tx.create(userRef, { memberId: uid, familyId: family.id, role: "owner", displayName, createdAt: now });
    tx.create(family.collection("devices").doc(uid), { memberId: uid, label: deviceLabel, platform: "web", createdAt: now, lastSeenAt: now });
  });
  return { memberId: uid, familyId: family.id, role: "owner", displayName };
});

export const createPairingCode = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const purpose = req.data?.purpose as Purpose;
  if (purpose !== "device" && purpose !== "member") throw new HttpsError("invalid-argument", "Invalid pairing purpose.");
  const family = await db.doc(`families/${profile.familyId}`).get();
  if (purpose === "member" && Number(family.get("memberCount") ?? 0) >= 2) throw new HttpsError("failed-precondition", "This family already has two members.");
  const code = newCode();
  const expiresAt = Timestamp.fromMillis(Date.now() + 10 * 60_000);
  await db.doc(`pairingCodes/${digest(code)}`).create({ familyId: profile.familyId, memberId: purpose === "device" ? profile.memberId : null, purpose, createdBy: uid, createdAt: FieldValue.serverTimestamp(), expiresAt, consumedAt: null });
  return { code, purpose, expiresAt: expiresAt.toDate().toISOString() };
});

export const redeemPairingCode = onCall(async req => {
  const uid = uidOf(req);
  await assertRedeemAllowed(uid);
  const code = cleanCode(req.data?.code);
  const displayName = typeof req.data?.displayName === "string" ? req.data.displayName.trim().slice(0, 60) : "";
  const deviceLabel = typeof req.data?.deviceLabel === "string" ? req.data.deviceLabel.trim().slice(0, 80) : "Web device";
  const userRef = db.doc(`users/${uid}`);
  const codeRef = db.doc(`pairingCodes/${digest(code)}`);
  let result: Profile | undefined;
  try {
    await db.runTransaction(async tx => {
      const [userSnap, codeSnap] = await Promise.all([tx.get(userRef), tx.get(codeRef)]);
      if (userSnap.exists) throw new HttpsError("already-exists", "This browser is already paired.");
      if (!codeSnap.exists) throw new HttpsError("not-found", "Pairing code not found.");
      const invite = codeSnap.data()!;
      const expires = invite.expiresAt as Timestamp;
      if (invite.consumedAt) throw new HttpsError("failed-precondition", "This pairing code was already used.");
      if (!expires || expires.toMillis() <= Date.now()) throw new HttpsError("deadline-exceeded", "Pairing code expired. Generate another.");
      const familyId = String(invite.familyId);
      const family = db.doc(`families/${familyId}`);
      const memberId = invite.purpose === "device" ? String(invite.memberId) : uid;
      const member = family.collection("members").doc(memberId);
      const memberSnap = await tx.get(member);
      if (invite.purpose === "device" && !memberSnap.exists) throw new HttpsError("not-found", "Member no longer exists.");
      if (invite.purpose === "member") {
        const familySnap = await tx.get(family);
        if (Number(familySnap.get("memberCount") ?? 0) >= 2) throw new HttpsError("failed-precondition", "Family already has two members.");
      }
      const name = invite.purpose === "device" ? String(memberSnap.get("displayName") ?? "MyLife member") : (displayName || "Family member");
      const role = invite.purpose === "device" && memberSnap.get("role") === "owner" ? "owner" : "member";
      if (invite.purpose === "member") {
        tx.create(member, { displayName: name, role, createdAt: FieldValue.serverTimestamp(), status: "active" });
        tx.update(family, { memberCount: FieldValue.increment(1) });
      }
      tx.create(userRef, { memberId, familyId, role, displayName: name, createdAt: FieldValue.serverTimestamp() });
      tx.create(family.collection("devices").doc(uid), { memberId, label: deviceLabel, platform: "web", createdAt: FieldValue.serverTimestamp(), lastSeenAt: FieldValue.serverTimestamp() });
      tx.update(codeRef, { consumedAt: FieldValue.serverTimestamp(), consumedBy: uid });
      result = { memberId, familyId, role, displayName: name };
    });
    await recordRedeemAttempt(uid, false);
  } catch (error) {
    await recordRedeemAttempt(uid, true);
    throw error;
  }
  return result!;
});

export const registerPushToken = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const token = typeof req.data?.token === "string" ? req.data.token : "";
  if (token.length < 40 || token.length > 4096) throw new HttpsError("invalid-argument", "Invalid push token.");
  await db.doc(`families/${profile.familyId}/devices/${uid}`).set({ memberId: profile.memberId, label: String(req.data?.deviceLabel ?? "Web device").slice(0, 80), platform: "web", pushToken: token, lastSeenAt: FieldValue.serverTimestamp() }, { merge: true });
  return { registered: true };
});

export const scheduleReminder = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const title = typeof req.data?.title === "string" ? req.data.title.trim().slice(0, 100) : "";
  const body = typeof req.data?.body === "string" ? req.data.body.trim().slice(0, 240) : "";
  const dueAtMs = Number(req.data?.dueAtMs);
  const recurrence = req.data?.recurrence === "daily" || req.data?.recurrence === "weekly" ? req.data.recurrence : "none";
  if (!title || !Number.isFinite(dueAtMs) || dueAtMs < Date.now() - 60_000 || dueAtMs > Date.now() + 365 * 86400_000) {
    throw new HttpsError("invalid-argument", "Set a title and a future time within one year.");
  }
  const ref = db.collection("families").doc(profile.familyId).collection("reminders").doc();
  await ref.create({ title, body, dueAt: Timestamp.fromMillis(dueAtMs), createdBy: profile.memberId, status: "pending", recurrence, createdAt: FieldValue.serverTimestamp() });
  return { reminderId: ref.id };
});

export const cancelReminder = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const reminderId = typeof req.data?.reminderId === "string" ? req.data.reminderId : "";
  if (!reminderId) throw new HttpsError("invalid-argument", "Reminder id is required.");
  const ref = db.doc(`families/${profile.familyId}/reminders/${reminderId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Reminder not found.");
  await ref.update({ status: "cancelled", cancelledAt: FieldValue.serverTimestamp() });
  return { cancelled: true };
});

export const dispatchDueReminders = onSchedule("every 1 minutes", async () => {
  const due = await db.collectionGroup("reminders").where("status", "==", "pending").where("dueAt", "<=", Timestamp.now()).limit(100).get();
  for (const reminder of due.docs) {
    const claimed = await db.runTransaction(async tx => {
      const snap = await tx.get(reminder.ref);
      if (!snap.exists || snap.get("status") !== "pending") return false;
      tx.update(reminder.ref, { status: "sending", claimedAt: FieldValue.serverTimestamp() });
      return true;
    });
    if (!claimed) continue;
    const familyId = reminder.ref.parent.parent?.id;
    if (!familyId) continue;
    const devices = await db.collection("families").doc(familyId).collection("devices").get();
    const tokens = devices.docs.map(item => item.get("pushToken")).filter((value): value is string => typeof value === "string" && value.length > 0);
    if (tokens.length) {
      await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: String(reminder.get("title") ?? "MyLife"), body: String(reminder.get("body") ?? "A reminder is due.") },
        data: { url: "/reminders" },
        webpush: { notification: { icon: "/icons/icon-192.png", badge: "/icons/badge-72.png" } }
      });
    }
    const recurrence = reminder.get("recurrence");
    if (recurrence === "daily" || recurrence === "weekly") {
      const next = reminder.get("dueAt").toMillis() + (recurrence === "daily" ? 86400_000 : 7 * 86400_000);
      await reminder.ref.update({ status: "pending", dueAt: Timestamp.fromMillis(next), lastSentAt: FieldValue.serverTimestamp(), deliveredTo: tokens.length });
    } else {
      await reminder.ref.update({ status: "sent", sentAt: FieldValue.serverTimestamp(), deliveredTo: tokens.length });
    }
  }
});

export const revokeDevice = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const deviceId = typeof req.data?.deviceId === "string" ? req.data.deviceId : "";
  if (!deviceId) throw new HttpsError("invalid-argument", "Device id is required.");
  const deviceRef = db.doc(`families/${profile.familyId}/devices/${deviceId}`);
  const device = await deviceRef.get();
  if (!device.exists) throw new HttpsError("not-found", "Device not found.");
  if (profile.role !== "owner" && device.get("memberId") !== profile.memberId && deviceId !== uid) {
    throw new HttpsError("permission-denied", "You can only revoke your own devices.");
  }
  await db.doc(`users/${deviceId}`).delete();
  await deviceRef.delete();
  return { revoked: true };
});

export const leaveFamily = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const devices = await db.collection(`families/${profile.familyId}/devices`).where("memberId", "==", profile.memberId).get();
  const batch = db.batch();
  for (const device of devices.docs) {
    batch.delete(db.doc(`users/${device.id}`));
    batch.delete(device.ref);
  }
  if (profile.role !== "owner") {
    batch.update(db.doc(`families/${profile.familyId}/members/${profile.memberId}`), { status: "left" });
    batch.update(db.doc(`families/${profile.familyId}`), { memberCount: FieldValue.increment(-1) });
  }
  await batch.commit();
  return { left: true };
});

export const createScriptableToken = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const token = randomBytes(32).toString("base64url");
  await db.doc(`widgetTokens/${digest(token)}`).create({ memberId: profile.memberId, familyId: profile.familyId, createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 90 * 86400_000), revokedAt: null });
  return { token, expiresInDays: 90 };
});

export const revokeScriptableToken = onCall(async req => {
  const uid = uidOf(req);
  const profile = await getProfile(uid);
  const token = typeof req.data?.token === "string" ? req.data.token : "";
  if (!token) throw new HttpsError("invalid-argument", "Token is required.");
  const ref = db.doc(`widgetTokens/${digest(token)}`);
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
  const snap = await db.doc(`widgetTokens/${digest(token)}`).get();
  const expires = snap.get("expiresAt") as Timestamp | undefined;
  if (!snap.exists || snap.get("revokedAt") || !expires || expires.toMillis() <= Date.now()) { res.status(401).json({ error: "invalid_token" }); return; }
  const memberId = String(snap.get("memberId"));
  const familyId = String(snap.get("familyId"));
  const [personal, family] = await Promise.all([
    db.collection("members").doc(memberId).collection("records").limit(100).get(),
    db.collection("families").doc(familyId).collection("records").limit(100).get()
  ]);
  const items: Array<Record<string, unknown>> = [...personal.docs, ...family.docs].filter(item => !item.get("deletedAt")).map(item => ({ id: item.id, ...item.data() } as Record<string, unknown>));
  res.set("Cache-Control", "no-store").status(200).json({ generatedAt: new Date().toISOString(), routines: items.filter(item => item.kind === "routine"), tasks: items.filter(item => item.kind === "task"), captures: items.filter(item => item.kind === "capture") });
});
