/**
 * Named voices that need no provider key: each one speaks through the phone's own text-to-speech
 * engine in a language and pitch of its own, and uses an installed voice of that language when the
 * phone has one. They sit at the top of the voice picker, above the phone's raw voice list.
 */
export type VoicePreset = {
  /** Stored as the bot's voice, in place of an engine voice identifier. */
  identifier: `preset:${string}`;
  name: string;
  language: string;
  gender: "female" | "male";
  pitch: number;
  rate?: number;
  /** What the preview says, in the voice's own language. */
  sample: string;
};

const PRESET_PREFIX = "preset:";

export const VOICE_PRESETS: readonly VoicePreset[] = [
  {
    identifier: "preset:te-female",
    name: "Lakshmi · తెలుగు (Telugu), female",
    language: "te-IN",
    gender: "female",
    pitch: 1.1,
    sample: "నమస్కారం, నేను లక్ష్మి. నేను ఇలా వినిపిస్తాను.",
  },
  {
    identifier: "preset:te-male",
    name: "Ravi · తెలుగు (Telugu), male",
    language: "te-IN",
    gender: "male",
    pitch: 0.85,
    sample: "నమస్కారం, నేను రవి. నేను ఇలా వినిపిస్తాను.",
  },
  {
    identifier: "preset:en-in-female",
    name: "Priya · Indian English, female",
    language: "en-IN",
    gender: "female",
    pitch: 1.1,
    sample: "Hi, I'm Priya. This is how I'll sound.",
  },
  {
    identifier: "preset:en-in-male",
    name: "Arjun · Indian English, male",
    language: "en-IN",
    gender: "male",
    pitch: 0.85,
    sample: "Hi, I'm Arjun. This is how I'll sound.",
  },
  {
    identifier: "preset:hi-female",
    name: "Ananya · हिन्दी (Hindi), female",
    language: "hi-IN",
    gender: "female",
    pitch: 1.1,
    sample: "नमस्ते, मैं अनन्या हूँ। मेरी आवाज़ ऐसी सुनाई देगी।",
  },
  {
    identifier: "preset:hi-male",
    name: "Rahul · हिन्दी (Hindi), male",
    language: "hi-IN",
    gender: "male",
    pitch: 0.85,
    sample: "नमस्ते, मैं राहुल हूँ। मेरी आवाज़ ऐसी सुनाई देगी।",
  },
  {
    identifier: "preset:en-us-female",
    name: "Aria · US English, female",
    language: "en-US",
    gender: "female",
    pitch: 1.1,
    sample: "Hi, I'm Aria. This is how I'll sound.",
  },
  {
    identifier: "preset:en-us-male",
    name: "Ethan · US English, male",
    language: "en-US",
    gender: "male",
    pitch: 0.85,
    sample: "Hi, I'm Ethan. This is how I'll sound.",
  },
  {
    identifier: "preset:en-gb-female",
    name: "Olivia · UK English, female",
    language: "en-GB",
    gender: "female",
    pitch: 1.1,
    sample: "Hello, I'm Olivia. This is how I'll sound.",
  },
  {
    identifier: "preset:en-gb-male",
    name: "Oliver · UK English, male",
    language: "en-GB",
    gender: "male",
    pitch: 0.85,
    sample: "Hello, I'm Oliver. This is how I'll sound.",
  },
];

export function isPresetVoice(id: string | undefined | null): id is `preset:${string}` {
  return typeof id === "string" && id.startsWith(PRESET_PREFIX);
}

export function voicePreset(id: string | undefined | null): VoicePreset | undefined {
  return isPresetVoice(id) ? VOICE_PRESETS.find((preset) => preset.identifier === id) : undefined;
}

type InstalledVoice = { identifier: string; language: string; name?: string };

function sameLanguage(voice: InstalledVoice, tag: string): boolean {
  return voice.language.replace(/_/g, "-").toLowerCase() === tag.toLowerCase();
}

// Engine voice names that are known to be male or female, so a preset can prefer the matching one.
const MALE_HINTS =
  /(\bmale|\b(rishi|daniel|aaron|arthur|fred|alex|tom|oliver)\b|-x-(tpd|iom|gbb|gbd|rjs|end|ene|hid|hie)-)/i;
const FEMALE_HINTS =
  /(female|\b(veena|lekha|samantha|karen|moira|kate|serena|martha|nicky)\b|-x-(iol|sfg|tpc|tpf|gba|gbc|ena|enc|hia|hic)-)/i;

/**
 * The installed engine voice a preset speaks with: one of its language whose name says the
 * preset's gender, else any voice of its language. Undefined leaves it to the engine's own voice
 * for the preset's language.
 */
export function engineVoiceForPreset(
  preset: VoicePreset,
  installed: readonly InstalledVoice[],
): string | undefined {
  const matching = installed.filter((voice) => sameLanguage(voice, preset.language));
  if (!matching.length) return undefined;
  const hint = preset.gender === "male" ? MALE_HINTS : FEMALE_HINTS;
  const label = (voice: InstalledVoice) => `${voice.identifier} ${voice.name ?? ""}`;
  const gendered = matching.find((voice) => hint.test(label(voice)));
  if (gendered) return gendered.identifier;
  // With no names to go by, the two genders still take different voices when there are two.
  const sorted = [...matching].sort((a, b) => a.identifier.localeCompare(b.identifier));
  return (preset.gender === "male" ? sorted[1] : sorted[0])?.identifier ?? sorted[0]?.identifier;
}

const TELUGU = /[\u0C00-\u0C7F]/;
const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * The language a piece of text has to be spoken in when its script is not the voice's own: a
 * Telugu reply read by an English voice comes out silent or as gibberish, so it switches to te-IN.
 */
export function scriptLanguage(text: string): string | undefined {
  if (TELUGU.test(text)) return "te-IN";
  if (DEVANAGARI.test(text)) return "hi-IN";
  return undefined;
}
