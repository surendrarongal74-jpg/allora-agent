/**
 * The typefaces a person can choose for the whole app (web and mobile, chat replies included).
 * Each is a Google Font, loaded on demand; "system" keeps the platform's own font. Indic-capable
 * families come first after the system font so every Indian script has a match.
 */
export const APP_FONTS = [
  { id: "system", label: "System", family: null },
  { id: "noto-sans", label: "Noto Sans", family: "Noto Sans" },
  { id: "poppins", label: "Poppins", family: "Poppins" },
  { id: "inter", label: "Inter", family: "Inter" },
  { id: "roboto", label: "Roboto", family: "Roboto" },
  { id: "mukta", label: "Mukta", family: "Mukta" },
  { id: "hind", label: "Hind", family: "Hind" },
  { id: "baloo-2", label: "Baloo 2", family: "Baloo 2" },
  { id: "noto-sans-devanagari", label: "Noto Sans Devanagari", family: "Noto Sans Devanagari" },
  { id: "noto-sans-telugu", label: "Noto Sans Telugu", family: "Noto Sans Telugu" },
  { id: "noto-sans-tamil", label: "Noto Sans Tamil", family: "Noto Sans Tamil" },
  { id: "noto-sans-bengali", label: "Noto Sans Bengali", family: "Noto Sans Bengali" },
  { id: "noto-sans-kannada", label: "Noto Sans Kannada", family: "Noto Sans Kannada" },
  { id: "noto-sans-malayalam", label: "Noto Sans Malayalam", family: "Noto Sans Malayalam" },
  { id: "noto-sans-gujarati", label: "Noto Sans Gujarati", family: "Noto Sans Gujarati" },
  { id: "noto-sans-gurmukhi", label: "Noto Sans Gurmukhi", family: "Noto Sans Gurmukhi" },
  { id: "noto-sans-oriya", label: "Noto Sans Oriya", family: "Noto Sans Oriya" },
  { id: "noto-nastaliq-urdu", label: "Noto Nastaliq Urdu", family: "Noto Nastaliq Urdu" },
  { id: "tiro-devanagari-hindi", label: "Tiro Devanagari Hindi", family: "Tiro Devanagari Hindi" },
  { id: "open-sans", label: "Open Sans", family: "Open Sans" },
  { id: "lato", label: "Lato", family: "Lato" },
  { id: "montserrat", label: "Montserrat", family: "Montserrat" },
  { id: "nunito", label: "Nunito", family: "Nunito" },
] as const;

export type AppFontId = (typeof APP_FONTS)[number]["id"];
export type AppFont = (typeof APP_FONTS)[number];

export const UI_FONT_STORAGE_KEY = "rakazo.uiFont";

export function appFont(id: string | null | undefined): AppFont {
  return APP_FONTS.find((font) => font.id === id) ?? APP_FONTS[0];
}

// Families published in one weight only; asking Google for a weight a family lacks fails.
const SINGLE_WEIGHT = new Set(["Tiro Devanagari Hindi"]);

/** The Google Fonts stylesheet for a family at the regular and bold weights the app uses. */
export function googleFontStylesheetUrl(family: string): string {
  const name = family.replace(/ /g, "+");
  const weights = SINGLE_WEIGHT.has(family) ? "400" : "400;700";
  return `https://fonts.googleapis.com/css2?family=${name}:wght@${weights}&display=swap`;
}

// The family native text draws with. Mobile sets it once the font file has loaded; shared
// components read it while rendering.
let activeFamily: string | undefined;

export function setActiveAppFontFamily(family: string | undefined): void {
  activeFamily = family;
}

export function activeAppFontFamily(): string | undefined {
  return activeFamily;
}

/** Style to put before a text element's own style, so an explicit fontFamily still wins. */
export function appFontStyle(): { fontFamily: string } | undefined {
  return activeFamily ? { fontFamily: activeFamily } : undefined;
}
