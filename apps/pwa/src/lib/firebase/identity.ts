import {
  onAuthStateChanged,
  signInAnonymously,
  type User
} from "firebase/auth";
import { getFirebaseAuth, firebaseConfigured } from "./config";

/**
 * Restores the persisted anonymous session and creates one only on first use.
 * Never call this from every render; use it once from the app bootstrap layer.
 */
export async function ensureAnonymousIdentity(): Promise<User | null> {
  if (!firebaseConfigured()) return null;

  const auth = getFirebaseAuth();
  const currentUser = auth.currentUser;
  if (currentUser) return currentUser;

  return new Promise<User>((resolve, reject) => {
    let unsubscribe = () => {};
    const timeout = window.setTimeout(() => {
      unsubscribe();
      reject(new Error("Timed out while restoring MyLife identity."));
    }, 10_000);

    unsubscribe = onAuthStateChanged(auth, async user => {
      if (user) {
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(user);
        return;
      }

      try {
        const credential = await signInAnonymously(auth);
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(credential.user);
      } catch (error) {
        window.clearTimeout(timeout);
        unsubscribe();
        reject(error);
      }
    });
  });
}
