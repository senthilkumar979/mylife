"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
exports.uidOf = uidOf;
exports.digest = digest;
exports.cleanCode = cleanCode;
exports.getProfile = getProfile;
exports.newCode = newCode;
exports.assertRedeemAllowed = assertRedeemAllowed;
exports.recordRedeemAttempt = recordRedeemAttempt;
const node_crypto_1 = require("node:crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
if (!(0, app_1.getApps)().length)
    (0, app_1.initializeApp)();
exports.db = (0, firestore_1.getFirestore)();
function uidOf(req) {
    if (!req.auth?.uid)
        throw new https_1.HttpsError("unauthenticated", "Restore your MyLife session first.");
    return req.auth.uid;
}
function digest(value) {
    return (0, node_crypto_1.createHash)("sha256").update(value).digest("hex");
}
function cleanCode(value) {
    if (typeof value !== "string")
        throw new https_1.HttpsError("invalid-argument", "Enter a pairing code.");
    const code = value.replace(/[-\s]/g, "").toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code))
        throw new https_1.HttpsError("invalid-argument", "Pairing codes contain eight letters or numbers.");
    return code;
}
async function getProfile(uid) {
    const snap = await exports.db.doc(`users/${uid}`).get();
    if (!snap.exists)
        throw new https_1.HttpsError("failed-precondition", "This device is not paired yet.");
    return snap.data();
}
function newCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return Array.from({ length: 8 }, () => alphabet[(0, node_crypto_1.randomInt)(alphabet.length)]).join("");
}
async function assertRedeemAllowed(uid) {
    const ref = exports.db.doc(`pairingAttempts/${uid}`);
    const snap = await ref.get();
    const windowStart = Number(snap.get("windowStart") ?? 0);
    const count = Number(snap.get("count") ?? 0);
    if (Date.now() - windowStart < 10 * 60_000 && count >= 8) {
        throw new https_1.HttpsError("resource-exhausted", "Too many pairing attempts. Wait a few minutes and try again.");
    }
}
async function recordRedeemAttempt(uid, failed) {
    const ref = exports.db.doc(`pairingAttempts/${uid}`);
    const snap = await ref.get();
    const windowStart = Number(snap.get("windowStart") ?? 0);
    const fresh = Date.now() - windowStart >= 10 * 60_000;
    await ref.set({ windowStart: fresh ? Date.now() : windowStart || Date.now(), count: failed ? (fresh ? 1 : Number(snap.get("count") ?? 0) + 1) : 0 });
}
//# sourceMappingURL=helpers.js.map