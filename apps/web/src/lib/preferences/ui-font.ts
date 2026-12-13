import type { AppFontId } from "@rakazo/ui-tokens";
import { appFont, googleFontStylesheetUrl, UI_FONT_STORAGE_KEY } from "@rakazo/ui-tokens";
import { readableLocalStorage } from "./stored-preference";

const LINK_ID = "rk-ui-font";
// What --font-sans falls back to: the platform font, as the stylesheet defines it.
const SYSTEM_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function getUiFontPreference(): AppFontId {
  try {
    return appFont(readableLocalStorage()?.getItem(UI_FONT_STORAGE_KEY)).id;
  } catch {
    return "system";
  }
}

/** Loads the chosen family and makes it the whole app's font, chat replies included. */
export function applyUiFont(id: string = getUiFontPreference()): void {
  if (typeof document === "undefined") return;
  const font = appFont(id);
  const root = document.documentElement;
  document.getElementById(LINK_ID)?.remove();
  if (!font.family) {
    root.style.removeProperty("--font-sans");
    return;
  }
  const link = document.createElement("link");
  link.id = LINK_ID;
  link.rel = "stylesheet";
  link.href = googleFontStylesheetUrl(font.family);
  document.head.appendChild(link);
  root.style.setProperty("--font-sans", `"${font.family}", ${SYSTEM_STACK}`);
}

export function setUiFont(id: AppFontId): void {
  try {
    readableLocalStorage()?.setItem(UI_FONT_STORAGE_KEY, id);
  } catch {
    // Private mode: the font still applies for this visit.
  }
  applyUiFont(id);
}
