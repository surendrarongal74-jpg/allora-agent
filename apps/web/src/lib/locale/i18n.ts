import { i18n } from "@lingui/core";
import { desktopBridge } from "../platform/desktop";
import { importChunk } from "../platform/preload-recovery";
import { applyUiDirection } from "./apply-ui-direction";
import type { UiLocale } from "./ui-locale";
import { persistUiLocale, resolveUiLocale } from "./ui-locale";

export { i18n };

type CatalogMessages = Parameters<typeof i18n.load>[1];
type CatalogModule = { messages: CatalogMessages };
type CatalogLoader = () => Promise<CatalogModule>;

const defaultCatalogLoaders: Record<UiLocale, CatalogLoader> = {
  en: () => import("@rakazo/i18n/locales/en/messages.po") as Promise<CatalogModule>,
  de: () => import("@rakazo/i18n/locales/de/messages.po") as Promise<CatalogModule>,
  ko: () => import("@rakazo/i18n/locales/ko/messages.po") as Promise<CatalogModule>,
  tr: () => import("@rakazo/i18n/locales/tr/messages.po") as Promise<CatalogModule>,
  hi: () => import("@rakazo/i18n/locales/hi/messages.po") as Promise<CatalogModule>,
  "pt-BR": () => import("@rakazo/i18n/locales/pt-BR/messages.po") as Promise<CatalogModule>,
  "zh-TW": () => import("@rakazo/i18n/locales/zh-TW/messages.po") as Promise<CatalogModule>,
  "zh-CN": () => import("@rakazo/i18n/locales/zh-CN/messages.po") as Promise<CatalogModule>,
  es: () => import("@rakazo/i18n/locales/es/messages.po") as Promise<CatalogModule>,
  ru: () => import("@rakazo/i18n/locales/ru/messages.po") as Promise<CatalogModule>,
  fr: () => import("@rakazo/i18n/locales/fr/messages.po") as Promise<CatalogModule>,
  he: () => import("@rakazo/i18n/locales/he/messages.po") as Promise<CatalogModule>,
  nl: () => import("@rakazo/i18n/locales/nl/messages.po") as Promise<CatalogModule>,
  ja: () => import("@rakazo/i18n/locales/ja/messages.po") as Promise<CatalogModule>,
  pl: () => import("@rakazo/i18n/locales/pl/messages.po") as Promise<CatalogModule>,
  th: () => import("@rakazo/i18n/locales/th/messages.po") as Promise<CatalogModule>,
  as: () => import("@rakazo/i18n/locales/as/messages.po") as Promise<CatalogModule>,
  bn: () => import("@rakazo/i18n/locales/bn/messages.po") as Promise<CatalogModule>,
  brx: () => import("@rakazo/i18n/locales/brx/messages.po") as Promise<CatalogModule>,
  doi: () => import("@rakazo/i18n/locales/doi/messages.po") as Promise<CatalogModule>,
  gu: () => import("@rakazo/i18n/locales/gu/messages.po") as Promise<CatalogModule>,
  kn: () => import("@rakazo/i18n/locales/kn/messages.po") as Promise<CatalogModule>,
  ks: () => import("@rakazo/i18n/locales/ks/messages.po") as Promise<CatalogModule>,
  kok: () => import("@rakazo/i18n/locales/kok/messages.po") as Promise<CatalogModule>,
  mai: () => import("@rakazo/i18n/locales/mai/messages.po") as Promise<CatalogModule>,
  ml: () => import("@rakazo/i18n/locales/ml/messages.po") as Promise<CatalogModule>,
  mni: () => import("@rakazo/i18n/locales/mni/messages.po") as Promise<CatalogModule>,
  mr: () => import("@rakazo/i18n/locales/mr/messages.po") as Promise<CatalogModule>,
  ne: () => import("@rakazo/i18n/locales/ne/messages.po") as Promise<CatalogModule>,
  or: () => import("@rakazo/i18n/locales/or/messages.po") as Promise<CatalogModule>,
  pa: () => import("@rakazo/i18n/locales/pa/messages.po") as Promise<CatalogModule>,
  sa: () => import("@rakazo/i18n/locales/sa/messages.po") as Promise<CatalogModule>,
  sat: () => import("@rakazo/i18n/locales/sat/messages.po") as Promise<CatalogModule>,
  sd: () => import("@rakazo/i18n/locales/sd/messages.po") as Promise<CatalogModule>,
  ta: () => import("@rakazo/i18n/locales/ta/messages.po") as Promise<CatalogModule>,
  te: () => import("@rakazo/i18n/locales/te/messages.po") as Promise<CatalogModule>,
  ur: () => import("@rakazo/i18n/locales/ur/messages.po") as Promise<CatalogModule>,
};

let catalogLoaders: Record<UiLocale, CatalogLoader> = defaultCatalogLoaders;
let activeLocale: UiLocale | null = null;
let activationGeneration = 0;

/** Test-only: replace catalog loaders (restore with `null`). */
export function setCatalogLoadersForTests(loaders: Record<UiLocale, CatalogLoader> | null): void {
  catalogLoaders = loaders ?? defaultCatalogLoaders;
  activeLocale = null;
  activationGeneration = 0;
}

export function getActiveUiLocale(): UiLocale {
  return activeLocale ?? resolveUiLocale();
}

async function loadCatalog(locale: UiLocale): Promise<CatalogMessages> {
  const { messages } = await importChunk(catalogLoaders[locale]);
  return messages;
}

function activateLoaded(locale: UiLocale, messages: CatalogMessages): UiLocale {
  i18n.load(locale, messages);
  i18n.activate(locale);
  activeLocale = locale;
  applyUiDirection(locale);
  // The desktop app's own menus, dialogs and setup window follow the language chosen here.
  void desktopBridge()
    ?.locale?.set(locale)
    .catch(() => undefined);
  return locale;
}

/**
 * Load and activate a locale. Concurrent calls: only the latest selection wins.
 * If the preferred catalog fails, falls back to English (then empty English).
 */
export async function activateUiLocale(locale: UiLocale): Promise<UiLocale> {
  // Bump first so a later "already active" selection cancels in-flight loads.
  const generation = ++activationGeneration;
  const isCurrent = () => generation === activationGeneration;

  if (activeLocale === locale && i18n.locale === locale) return locale;

  try {
    const messages = await loadCatalog(locale);
    if (!isCurrent()) return getActiveUiLocale();
    return activateLoaded(locale, messages);
  } catch {
    if (!isCurrent()) return getActiveUiLocale();
    if (locale !== "en") {
      try {
        const messages = await loadCatalog("en");
        if (!isCurrent()) return getActiveUiLocale();
        return activateLoaded("en", messages);
      } catch {
        // Continue to empty English below.
      }
    }
    if (!isCurrent()) return getActiveUiLocale();
    return activateLoaded("en", {});
  }
}

/** Resolve preferred locale and load only that catalog. */
export async function bootstrapI18n(preferred: UiLocale = resolveUiLocale()): Promise<UiLocale> {
  return activateUiLocale(preferred);
}

export async function setUiLocale(locale: UiLocale): Promise<UiLocale> {
  persistUiLocale(locale);
  const activation = activateUiLocale(locale);
  const generation = activationGeneration;
  const activated = await activation;
  // Only rewrite storage on fallback when this call is still the latest selection.
  if (generation === activationGeneration && activated !== locale) {
    persistUiLocale(activated);
  }
  return activated;
}
