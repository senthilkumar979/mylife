import * as SecureStore from "expo-secure-store";

const KEY = "mylife.backup.rememberedPassphrase";

export type PassphraseReadResult =
  | { status: "ok"; passphrase: string }
  | { status: "missing" }
  | { status: "unavailable"; reason: string };

/**
 * Remembered passphrase uses AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY so background
 * backup can read it while the device is locked after the user has unlocked once
 * since reboot. It still does not migrate to a new device.
 */
export async function readRememberedPassphrase(): Promise<PassphraseReadResult> {
  try {
    const passphrase = await SecureStore.getItemAsync(KEY);
    if (!passphrase) return { status: "missing" };
    return { status: "ok", passphrase };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn("[MyLife] Keychain passphrase unavailable:", reason);
    return { status: "unavailable", reason };
  }
}

export async function getRememberedPassphrase(): Promise<string | null> {
  const result = await readRememberedPassphrase();
  return result.status === "ok" ? result.passphrase : null;
}

export async function rememberPassphrase(passphrase: string): Promise<void> {
  if (!passphrase.trim()) throw new Error("Passphrase cannot be empty");
  await SecureStore.setItemAsync(KEY, passphrase, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
  });
}

export async function forgetPassphrase(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
