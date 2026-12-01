import { describe, expect, it } from "vitest";
import {
  engineVoiceForPreset,
  isPresetVoice,
  scriptLanguage,
  VOICE_PRESETS,
  voicePreset,
} from "./voice-presets";

describe("voice presets", () => {
  it("offers named female and male voices in Telugu, Hindi, Indian, US and UK English", () => {
    expect(VOICE_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const language of ["te-IN", "hi-IN", "en-IN", "en-US", "en-GB"]) {
      const genders = VOICE_PRESETS.filter((p) => p.language === language).map((p) => p.gender);
      expect(genders.sort(), language).toEqual(["female", "male"]);
    }
    expect(new Set(VOICE_PRESETS.map((p) => p.identifier)).size).toBe(VOICE_PRESETS.length);
  });

  it("recognizes preset ids", () => {
    expect(isPresetVoice("preset:te-female")).toBe(true);
    expect(isPresetVoice("en-us-x-iol-local")).toBe(false);
    expect(voicePreset("preset:te-male")?.language).toBe("te-IN");
    expect(voicePreset("preset:nope")).toBeUndefined();
  });

  it("picks an installed voice of the preset's language, by gender when the name says it", () => {
    const installed = [
      { identifier: "en-in-x-ena-local", language: "en-IN" },
      { identifier: "en-in-x-end-local", language: "en-IN" },
      { identifier: "te-in-x-abc-local", language: "te-IN" },
      { identifier: "en-us-x-iol-local", language: "en-US" },
    ];
    const female = voicePreset("preset:en-in-female")!;
    const male = voicePreset("preset:en-in-male")!;
    expect(engineVoiceForPreset(female, installed)).toBe("en-in-x-ena-local");
    expect(engineVoiceForPreset(male, installed)).toBe("en-in-x-end-local");
    expect(engineVoiceForPreset(voicePreset("preset:te-female")!, installed)).toBe(
      "te-in-x-abc-local",
    );
    expect(engineVoiceForPreset(voicePreset("preset:hi-male")!, installed)).toBeUndefined();
  });

  it("reads Telugu and Hindi script so a reply is spoken in its own language", () => {
    expect(scriptLanguage("నమస్కారం")).toBe("te-IN");
    expect(scriptLanguage("नमस्ते")).toBe("hi-IN");
    expect(scriptLanguage("Hello")).toBeUndefined();
  });
});
