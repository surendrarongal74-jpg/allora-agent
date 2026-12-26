import { EventEmitter, requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export type PhononStatus = {
  available: boolean;
  installed: boolean;
  language?: "en" | null;
  sampleRate?: number;
};
export type PhononProgress = { receivedBytes: number; totalBytes: number; file: string };

type PhononNativeModule = {
  status(): PhononStatus;
  installModel(): Promise<{ installed: boolean; language: "en" }>;
  speak(text: string): Promise<{ spoken: boolean; sampleRate: number }>;
  stop(): boolean;
  unload(): Promise<boolean>;
};
const native = Platform.OS === "android"
  ? requireOptionalNativeModule<PhononNativeModule>("RakazoPhonon")
  : null;
const emitter = native ? new EventEmitter(native as never) : null;

export function phononStatus(): PhononStatus {
  if (!native) return { available: false, installed: false };
  try { return native.status(); }
  catch { return { available: false, installed: false }; }
}

export async function installPhononEnglish(
  onProgress?: (progress: PhononProgress) => void,
): Promise<boolean> {
  if (!native) return false;
  const subscription = onProgress
    ? emitter?.addListener("onModelProgress", onProgress)
    : undefined;
  try { return (await native.installModel()).installed; }
  finally { subscription?.remove(); }
}

export async function speakPhononEnglish(text: string): Promise<boolean> {
  if (!native || Platform.OS !== "android") return false;
  return (await native.speak(text)).spoken;
}
export function stopPhononSpeech(): void { native?.stop(); }
export async function unloadPhonon(): Promise<void> { await native?.unload(); }
