import * as SecureStore from "expo-secure-store";

const PHONE_STORAGE_KEY = "rakazo.keepDataOnPhone";

/** On unless the user turned it off: finished chats move to the phone. */
let enabled = true;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function getPhoneStorageEnabled(): boolean {
  return enabled;
}

export async function loadPhoneStoragePreference(): Promise<boolean> {
  try {
    enabled = (await SecureStore.getItemAsync(PHONE_STORAGE_KEY)) !== "off";
  } catch {
    // Keep the in-memory choice when SecureStore is unavailable.
  }
  notify();
  return enabled;
}

export async function setPhoneStorageEnabled(value: boolean): Promise<boolean> {
  enabled = value;
  // Paint the switch before SecureStore resolves.
  notify();
  try {
    await SecureStore.setItemAsync(PHONE_STORAGE_KEY, value ? "on" : "off");
  } catch {
    // Keep the in-memory choice when SecureStore is unavailable.
  }
  return value;
}

export function subscribePhoneStorage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
