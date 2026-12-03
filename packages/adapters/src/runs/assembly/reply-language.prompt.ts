/** English names of the app languages, so the model knows which language a code means. */
const LANGUAGE_NAMES: Record<string, string> = {
  as: "Assamese",
  bn: "Bengali",
  brx: "Bodo",
  doi: "Dogri",
  gu: "Gujarati",
  hi: "Hindi",
  kn: "Kannada",
  ks: "Kashmiri",
  kok: "Konkani",
  mai: "Maithili",
  ml: "Malayalam",
  "mni-Mtei": "Manipuri (Meitei Mayek script)",
  mr: "Marathi",
  ne: "Nepali",
  or: "Odia",
  pa: "Punjabi",
  sa: "Sanskrit",
  sat: "Santali (Ol Chiki script)",
  sd: "Sindhi",
  ta: "Tamil",
  te: "Telugu",
  ur: "Urdu",
  de: "German",
  ko: "Korean",
  tr: "Turkish",
  "pt-BR": "Brazilian Portuguese",
  "zh-CN": "Simplified Chinese",
  "zh-TW": "Traditional Chinese",
  es: "Spanish",
  ru: "Russian",
  fr: "French",
  he: "Hebrew",
  nl: "Dutch",
  ja: "Japanese",
  pl: "Polish",
  th: "Thai",
};

/**
 * Per-turn note naming the language the user picked for the app, so replies follow it. Kept out
 * of the system prompt so the cached prefix stays the same for every user. English (or no
 * choice) adds nothing: the model already answers in the language the user writes.
 */
export function replyLanguageInstruction(locale: string | null | undefined): string | undefined {
  if (!locale || locale === "en") return undefined;
  const language = LANGUAGE_NAMES[locale];
  if (!language) return undefined;
  return `<reply_language>\nThe user chose ${language} as their app language. Reply in ${language}, in its native script, unless they write to you in another language or ask for one. Keep code, commands, URLs and names unchanged.\n</reply_language>`;
}
