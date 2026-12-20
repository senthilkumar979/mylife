import { onAuthStateChanged, signInAnonymously, type User } from "firebase/auth";
import { firebaseConfigured, getFirebaseAuth } from "./config";
export async function ensureAnonymousIdentity(): Promise<User | null> {
  if (!firebaseConfigured()) return null;
  const auth = getFirebaseAuth();
  if (auth.currentUser) return auth.currentUser;
  return new Promise<User>((resolve,reject) => {
    let unsubscribe = () => {};
    const timeout = window.setTimeout(() => { unsubscribe(); reject(new Error("Timed out restoring MyLife identity.")); },10000);
    unsubscribe = onAuthStateChanged(auth,async user => {
      if (user) { window.clearTimeout(timeout); unsubscribe(); resolve(user); return; }
      try { const credential = await signInAnonymously(auth); window.clearTimeout(timeout); unsubscribe(); resolve(credential.user); }
      catch (error) { window.clearTimeout(timeout); unsubscribe(); reject(error); }
    });
  });
}