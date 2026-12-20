import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { browserLocalPersistence, getAuth, initializeAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import { getMessaging, isSupported, type Messaging } from "firebase/messaging";

const required = ["NEXT_PUBLIC_FIREBASE_API_KEY","NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN","NEXT_PUBLIC_FIREBASE_PROJECT_ID","NEXT_PUBLIC_FIREBASE_APP_ID"] as const;
export function firebaseConfigured(): boolean { return required.every(key => Boolean(process.env[key])); }
let app: FirebaseApp | undefined, auth: Auth | undefined, db: Firestore | undefined, functions: Functions | undefined;
export function getFirebaseApp(): FirebaseApp {
  if (!firebaseConfigured()) throw new Error("Firebase is not configured. Add the PWA Firebase web app settings.");
  if (!app) app = getApps()[0] ?? initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
  });
  return app;
}
export function getFirebaseAuth(): Auth {
  if (!auth) { const instance = getFirebaseApp(); try { auth = initializeAuth(instance,{persistence:browserLocalPersistence}); } catch { auth = getAuth(instance); } }
  return auth;
}
export function getFirestoreDb(): Firestore { if (!db) db = getFirestore(getFirebaseApp()); return db; }
export function getFunctionsClient(): Functions { if (!functions) functions = getFunctions(getFirebaseApp(),"europe-west1"); return functions; }
export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === "undefined" || !(await isSupported())) return null;
  return getMessaging(getFirebaseApp());
}