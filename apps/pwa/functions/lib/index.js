"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scriptableRead = exports.revokeScriptableToken = exports.createScriptableToken = exports.leaveFamily = exports.revokeDevice = exports.dispatchDueReminders = exports.cancelReminder = exports.scheduleReminder = exports.registerPushToken = exports.redeemPairingCode = exports.createPairingCode = exports.createFamily = void 0;
const node_crypto_1 = require("node:crypto");
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const v2_1 = require("firebase-functions/v2");
const helpers_js_1 = require("./helpers.js");
(0, v2_1.setGlobalOptions)({ region: "europe-west1", maxInstances: 10 });
exports.createFamily = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const displayName = typeof req.data?.displayName === "string" ? req.data.displayName.trim().slice(0, 60) : "";
    const deviceLabel = typeof req.data?.deviceLabel === "string" ? req.data.deviceLabel.trim().slice(0, 80) : "Web device";
    if (!displayName)
        throw new https_1.HttpsError("invalid-argument", "Enter your display name.");
    const userRef = helpers_js_1.db.doc(`users/${uid}`);
    if ((await userRef.get()).exists)
        throw new https_1.HttpsError("already-exists", "This browser is already paired.");
    const family = helpers_js_1.db.collection("families").doc();
    const member = family.collection("members").doc(uid);
    const now = firestore_1.FieldValue.serverTimestamp();
    await helpers_js_1.db.runTransaction(async (tx) => {
        tx.create(family, { name: "MyLife family", createdAt: now, createdBy: uid, memberCount: 1 });
        tx.create(member, { displayName, role: "owner", createdAt: now, status: "active" });
        tx.create(userRef, { memberId: uid, familyId: family.id, role: "owner", displayName, createdAt: now });
        tx.create(family.collection("devices").doc(uid), { memberId: uid, label: deviceLabel, platform: "web", createdAt: now, lastSeenAt: now });
    });
    return { memberId: uid, familyId: family.id, role: "owner", displayName };
});
exports.createPairingCode = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const purpose = req.data?.purpose;
    if (purpose !== "device" && purpose !== "member")
        throw new https_1.HttpsError("invalid-argument", "Invalid pairing purpose.");
    const family = await helpers_js_1.db.doc(`families/${profile.familyId}`).get();
    if (purpose === "member" && Number(family.get("memberCount") ?? 0) >= 2)
        throw new https_1.HttpsError("failed-precondition", "This family already has two members.");
    const code = (0, helpers_js_1.newCode)();
    const expiresAt = firestore_1.Timestamp.fromMillis(Date.now() + 10 * 60_000);
    await helpers_js_1.db.doc(`pairingCodes/${(0, helpers_js_1.digest)(code)}`).create({ familyId: profile.familyId, memberId: purpose === "device" ? profile.memberId : null, purpose, createdBy: uid, createdAt: firestore_1.FieldValue.serverTimestamp(), expiresAt, consumedAt: null });
    return { code, purpose, expiresAt: expiresAt.toDate().toISOString() };
});
exports.redeemPairingCode = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    await (0, helpers_js_1.assertRedeemAllowed)(uid);
    const code = (0, helpers_js_1.cleanCode)(req.data?.code);
    const displayName = typeof req.data?.displayName === "string" ? req.data.displayName.trim().slice(0, 60) : "";
    const deviceLabel = typeof req.data?.deviceLabel === "string" ? req.data.deviceLabel.trim().slice(0, 80) : "Web device";
    const userRef = helpers_js_1.db.doc(`users/${uid}`);
    const codeRef = helpers_js_1.db.doc(`pairingCodes/${(0, helpers_js_1.digest)(code)}`);
    let result;
    try {
        await helpers_js_1.db.runTransaction(async (tx) => {
            const [userSnap, codeSnap] = await Promise.all([tx.get(userRef), tx.get(codeRef)]);
            if (userSnap.exists)
                throw new https_1.HttpsError("already-exists", "This browser is already paired.");
            if (!codeSnap.exists)
                throw new https_1.HttpsError("not-found", "Pairing code not found.");
            const invite = codeSnap.data();
            const expires = invite.expiresAt;
            if (invite.consumedAt)
                throw new https_1.HttpsError("failed-precondition", "This pairing code was already used.");
            if (!expires || expires.toMillis() <= Date.now())
                throw new https_1.HttpsError("deadline-exceeded", "Pairing code expired. Generate another.");
            const familyId = String(invite.familyId);
            const family = helpers_js_1.db.doc(`families/${familyId}`);
            const memberId = invite.purpose === "device" ? String(invite.memberId) : uid;
            const member = family.collection("members").doc(memberId);
            const memberSnap = await tx.get(member);
            if (invite.purpose === "device" && !memberSnap.exists)
                throw new https_1.HttpsError("not-found", "Member no longer exists.");
            if (invite.purpose === "member") {
                const familySnap = await tx.get(family);
                if (Number(familySnap.get("memberCount") ?? 0) >= 2)
                    throw new https_1.HttpsError("failed-precondition", "Family already has two members.");
            }
            const name = invite.purpose === "device" ? String(memberSnap.get("displayName") ?? "MyLife member") : (displayName || "Family member");
            const role = invite.purpose === "device" && memberSnap.get("role") === "owner" ? "owner" : "member";
            if (invite.purpose === "member") {
                tx.create(member, { displayName: name, role, createdAt: firestore_1.FieldValue.serverTimestamp(), status: "active" });
                tx.update(family, { memberCount: firestore_1.FieldValue.increment(1) });
            }
            tx.create(userRef, { memberId, familyId, role, displayName: name, createdAt: firestore_1.FieldValue.serverTimestamp() });
            tx.create(family.collection("devices").doc(uid), { memberId, label: deviceLabel, platform: "web", createdAt: firestore_1.FieldValue.serverTimestamp(), lastSeenAt: firestore_1.FieldValue.serverTimestamp() });
            tx.update(codeRef, { consumedAt: firestore_1.FieldValue.serverTimestamp(), consumedBy: uid });
            result = { memberId, familyId, role, displayName: name };
        });
        await (0, helpers_js_1.recordRedeemAttempt)(uid, false);
    }
    catch (error) {
        await (0, helpers_js_1.recordRedeemAttempt)(uid, true);
        throw error;
    }
    return result;
});
exports.registerPushToken = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const token = typeof req.data?.token === "string" ? req.data.token : "";
    if (token.length < 40 || token.length > 4096)
        throw new https_1.HttpsError("invalid-argument", "Invalid push token.");
    await helpers_js_1.db.doc(`families/${profile.familyId}/devices/${uid}`).set({ memberId: profile.memberId, label: String(req.data?.deviceLabel ?? "Web device").slice(0, 80), platform: "web", pushToken: token, lastSeenAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    return { registered: true };
});
exports.scheduleReminder = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const title = typeof req.data?.title === "string" ? req.data.title.trim().slice(0, 100) : "";
    const body = typeof req.data?.body === "string" ? req.data.body.trim().slice(0, 240) : "";
    const dueAtMs = Number(req.data?.dueAtMs);
    const recurrence = req.data?.recurrence === "daily" || req.data?.recurrence === "weekly" ? req.data.recurrence : "none";
    if (!title || !Number.isFinite(dueAtMs) || dueAtMs < Date.now() - 60_000 || dueAtMs > Date.now() + 365 * 86400_000) {
        throw new https_1.HttpsError("invalid-argument", "Set a title and a future time within one year.");
    }
    const ref = helpers_js_1.db.collection("families").doc(profile.familyId).collection("reminders").doc();
    await ref.create({ title, body, dueAt: firestore_1.Timestamp.fromMillis(dueAtMs), createdBy: profile.memberId, status: "pending", recurrence, createdAt: firestore_1.FieldValue.serverTimestamp() });
    return { reminderId: ref.id };
});
exports.cancelReminder = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const reminderId = typeof req.data?.reminderId === "string" ? req.data.reminderId : "";
    if (!reminderId)
        throw new https_1.HttpsError("invalid-argument", "Reminder id is required.");
    const ref = helpers_js_1.db.doc(`families/${profile.familyId}/reminders/${reminderId}`);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError("not-found", "Reminder not found.");
    await ref.update({ status: "cancelled", cancelledAt: firestore_1.FieldValue.serverTimestamp() });
    return { cancelled: true };
});
exports.dispatchDueReminders = (0, scheduler_1.onSchedule)("every 1 minutes", async () => {
    const due = await helpers_js_1.db.collectionGroup("reminders").where("status", "==", "pending").where("dueAt", "<=", firestore_1.Timestamp.now()).limit(100).get();
    for (const reminder of due.docs) {
        const claimed = await helpers_js_1.db.runTransaction(async (tx) => {
            const snap = await tx.get(reminder.ref);
            if (!snap.exists || snap.get("status") !== "pending")
                return false;
            tx.update(reminder.ref, { status: "sending", claimedAt: firestore_1.FieldValue.serverTimestamp() });
            return true;
        });
        if (!claimed)
            continue;
        const familyId = reminder.ref.parent.parent?.id;
        if (!familyId)
            continue;
        const devices = await helpers_js_1.db.collection("families").doc(familyId).collection("devices").get();
        const tokens = devices.docs.map(item => item.get("pushToken")).filter((value) => typeof value === "string" && value.length > 0);
        if (tokens.length) {
            await (0, messaging_1.getMessaging)().sendEachForMulticast({
                tokens,
                notification: { title: String(reminder.get("title") ?? "MyLife"), body: String(reminder.get("body") ?? "A reminder is due.") },
                data: { url: "/reminders" },
                webpush: { notification: { icon: "/icons/icon-192.png", badge: "/icons/badge-72.png" } }
            });
        }
        const recurrence = reminder.get("recurrence");
        if (recurrence === "daily" || recurrence === "weekly") {
            const next = reminder.get("dueAt").toMillis() + (recurrence === "daily" ? 86400_000 : 7 * 86400_000);
            await reminder.ref.update({ status: "pending", dueAt: firestore_1.Timestamp.fromMillis(next), lastSentAt: firestore_1.FieldValue.serverTimestamp(), deliveredTo: tokens.length });
        }
        else {
            await reminder.ref.update({ status: "sent", sentAt: firestore_1.FieldValue.serverTimestamp(), deliveredTo: tokens.length });
        }
    }
});
exports.revokeDevice = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const deviceId = typeof req.data?.deviceId === "string" ? req.data.deviceId : "";
    if (!deviceId)
        throw new https_1.HttpsError("invalid-argument", "Device id is required.");
    const deviceRef = helpers_js_1.db.doc(`families/${profile.familyId}/devices/${deviceId}`);
    const device = await deviceRef.get();
    if (!device.exists)
        throw new https_1.HttpsError("not-found", "Device not found.");
    if (profile.role !== "owner" && device.get("memberId") !== profile.memberId && deviceId !== uid) {
        throw new https_1.HttpsError("permission-denied", "You can only revoke your own devices.");
    }
    await helpers_js_1.db.doc(`users/${deviceId}`).delete();
    await deviceRef.delete();
    return { revoked: true };
});
exports.leaveFamily = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const devices = await helpers_js_1.db.collection(`families/${profile.familyId}/devices`).where("memberId", "==", profile.memberId).get();
    const batch = helpers_js_1.db.batch();
    for (const device of devices.docs) {
        batch.delete(helpers_js_1.db.doc(`users/${device.id}`));
        batch.delete(device.ref);
    }
    if (profile.role !== "owner") {
        batch.update(helpers_js_1.db.doc(`families/${profile.familyId}/members/${profile.memberId}`), { status: "left" });
        batch.update(helpers_js_1.db.doc(`families/${profile.familyId}`), { memberCount: firestore_1.FieldValue.increment(-1) });
    }
    await batch.commit();
    return { left: true };
});
exports.createScriptableToken = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    await helpers_js_1.db.doc(`widgetTokens/${(0, helpers_js_1.digest)(token)}`).create({ memberId: profile.memberId, familyId: profile.familyId, createdAt: firestore_1.FieldValue.serverTimestamp(), expiresAt: firestore_1.Timestamp.fromMillis(Date.now() + 90 * 86400_000), revokedAt: null });
    return { token, expiresInDays: 90 };
});
exports.revokeScriptableToken = (0, https_1.onCall)(async (req) => {
    const uid = (0, helpers_js_1.uidOf)(req);
    const profile = await (0, helpers_js_1.getProfile)(uid);
    const token = typeof req.data?.token === "string" ? req.data.token : "";
    if (!token)
        throw new https_1.HttpsError("invalid-argument", "Token is required.");
    const ref = helpers_js_1.db.doc(`widgetTokens/${(0, helpers_js_1.digest)(token)}`);
    const snap = await ref.get();
    if (!snap.exists || snap.get("memberId") !== profile.memberId)
        throw new https_1.HttpsError("not-found", "Token not found.");
    await ref.update({ revokedAt: firestore_1.FieldValue.serverTimestamp() });
    return { revoked: true };
});
exports.scriptableRead = (0, https_1.onRequest)(async (req, res) => {
    if (req.method !== "GET") {
        res.status(405).send("Method not allowed");
        return;
    }
    const header = req.header("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token || token.length > 256) {
        res.status(401).json({ error: "unauthorized" });
        return;
    }
    const snap = await helpers_js_1.db.doc(`widgetTokens/${(0, helpers_js_1.digest)(token)}`).get();
    const expires = snap.get("expiresAt");
    if (!snap.exists || snap.get("revokedAt") || !expires || expires.toMillis() <= Date.now()) {
        res.status(401).json({ error: "invalid_token" });
        return;
    }
    const memberId = String(snap.get("memberId"));
    const familyId = String(snap.get("familyId"));
    const [personal, family] = await Promise.all([
        helpers_js_1.db.collection("members").doc(memberId).collection("records").limit(100).get(),
        helpers_js_1.db.collection("families").doc(familyId).collection("records").limit(100).get()
    ]);
    const items = [...personal.docs, ...family.docs].filter(item => !item.get("deletedAt")).map(item => ({ id: item.id, ...item.data() }));
    res.set("Cache-Control", "no-store").status(200).json({ generatedAt: new Date().toISOString(), routines: items.filter(item => item.kind === "routine"), tasks: items.filter(item => item.kind === "task"), captures: items.filter(item => item.kind === "capture") });
});
//# sourceMappingURL=index.js.map