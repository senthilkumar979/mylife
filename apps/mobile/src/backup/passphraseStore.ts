import * as SecureStore from "expo-secure-store";

const KEY = "mylife.backup.rememberedPassphrase";

export async function getRememberedPassphrase(): Promise<string | null> {
  try {
    return (await SecureStore.getItemAsync(KEY)) ?? null;
  } catch {
    return null;
  }
}

export async function rememberPassphrase(passphrase: string): Promise<void> {
  if (!passphrase.trim()) throw new Error("Passphrase cannot be empty");
  await SecureStore.setItemAsync(KEY, passphrase, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
}

export async function forgetPassphrase(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
