/**
 * Which language the agent answers in. A message's own language always wins, so someone who
 * writes or speaks Telugu (in its script or romanized) is answered in Telugu whatever the app is
 * set to. The app language is the fallback for turns with no message of theirs to read, such as a
 * routine, a reaction, or a short voice-call reply. Per-turn, beside the current time, so the
 * cacheable system prompt stays the same for everyone.
 */
const LANGUAGE_NAMES: Record<string, string> = {
  de: "German",
  es: "Spanish",
  fr: "French",
  he: "Hebrew",
  hi: "Hindi",
  ja: "Japanese",
  ko: "Korean",
  nl: "Dutch",
  pl: "Polish",
  "pt-BR": "Brazilian Portuguese",
  ru: "Russian",
  te: "Telugu (తెలుగు)",
  th: "Thai",
  tr: "Turkish",
  "zh-CN": "Simplified Chinese",
  "zh-TW": "Traditional Chinese",
};

/** The language name for an app locale, or undefined for English and unknown codes. */
export function replyLanguageName(locale: string | null | undefined): string | undefined {
  if (!locale) return undefined;
  return LANGUAGE_NAMES[locale] ?? LANGUAGE_NAMES[locale.split("-")[0] ?? ""];
}

/** Telugu script: U+0C00–U+0C7F. */
const TELUGU_SCRIPT = /[\u0C00-\u0C7F]/;

export function writesTelugu(text: string | null | undefined): boolean {
  return Boolean(text && TELUGU_SCRIPT.test(text));
}

export function replyLanguageInstruction(
  locale: string | null | undefined,
  latestUserText?: string | null,
): string | undefined {
  const appLanguage = replyLanguageName(locale);
  const telugu = writesTelugu(latestUserText);
  if (!appLanguage && !telugu) return undefined;
  const lines = [
    "Reply in the language of the user's latest message, including spoken messages on a voice call. If it is written or spoken in Telugu (Telugu script or romanized Telugu), reply in natural Telugu script.",
  ];
  if (telugu) lines.push("The user's latest message is in Telugu: reply in Telugu.");
  if (appLanguage)
    lines.push(
      `The user's app language is ${appLanguage}. When their message gives no clear language (a routine, a reaction, an attachment with no text), reply in ${appLanguage}. Keep code, commands, URLs and product names as they are.`,
    );
  return lines.join(" ");
}
