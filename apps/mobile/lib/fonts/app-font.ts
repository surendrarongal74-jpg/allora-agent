import { bestEffort } from "@rakazo/logging/best-effort";
import type { AppFontId } from "@rakazo/ui-tokens";
import {
  appFont,
  googleFontStylesheetUrl,
  setActiveAppFontFamily,
  UI_FONT_STORAGE_KEY,
} from "@rakazo/ui-tokens";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

let current: AppFontId = "system";
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeAppFont(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAppFont(): AppFontId {
  return current;
}

export function useAppFont(): AppFontId {
  return useSyncExternalStore(subscribeAppFont, getAppFont, getAppFont);
}

/** The regular-weight font file Google serves to apps (TrueType, unlike the browser's WOFF2). */
async function fontFileUrl(family: string): Promise<string> {
  const css = await fetch(googleFontStylesheetUrl(family)).then((response) => {
    if (!response.ok) throw new Error(`Font stylesheet ${response.status}`);
    return response.text();
  });
  const regular =
    css.split("@font-face").find((face) => /font-weight:\s*400/.test(face)) ?? css;
  const url = regular.match(/url\((https:[^)]+)\)/)?.[1];
  if (!url) throw new Error("No font file in the stylesheet");
  return url;
}

/** Loads a family under its own name; text keeps the system font if this fails. */
async function loadFamily(id: AppFontId): Promise<boolean> {
  const font = appFont(id);
  if (!font.family) {
    setActiveAppFontFamily(undefined);
    return true;
  }
  const Font = await import("expo-font");
  if (!Font.isLoaded(font.family)) {
    await Font.loadAsync({ [font.family]: await fontFileUrl(font.family) });
  }
  setActiveAppFontFamily(font.family);
  return true;
}

/** Startup: the saved font, given a few seconds before the app draws without it. */
export async function loadAppFont(): Promise<void> {
  const saved = await bestEffort(
    "read the app font",
    SecureStore.getItemAsync(UI_FONT_STORAGE_KEY),
  );
  current = appFont(saved).id;
  if (current === "system") return;
  const loaded = loadFamily(current).catch(() => false);
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 4000));
  await Promise.race([loaded, timeout]);
  notify();
}

/**
 * Saves the font and reloads the app so every screen, chat replies included, redraws in it.
 * Where the app cannot reload itself, new text uses it from now on.
 */
export async function setAppFont(id: AppFontId): Promise<void> {
  await loadFamily(id);
  current = id;
  await SecureStore.setItemAsync(UI_FONT_STORAGE_KEY, id);
  notify();
  const Updates = await import("expo-updates");
  await Updates.reloadAsync().catch(() => undefined);
}
