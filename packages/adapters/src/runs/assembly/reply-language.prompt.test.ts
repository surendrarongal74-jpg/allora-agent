import { describe, expect, it } from "vitest";
import {
  replyLanguageInstruction,
  replyLanguageName,
  writesTelugu,
} from "./reply-language.prompt.js";

describe("replyLanguageInstruction", () => {
  it("adds nothing for an English user writing English", () => {
    expect(replyLanguageInstruction("en", "What's on my calendar?")).toBeUndefined();
    expect(replyLanguageInstruction(null, "hi")).toBeUndefined();
  });

  it("answers Telugu messages in Telugu whatever the app language", () => {
    const note = replyLanguageInstruction("en", "నా క్యాలెండర్‌లో ఏముంది?");
    expect(note).toContain("reply in Telugu");
    expect(writesTelugu("hello")).toBe(false);
  });

  it("falls back to the app language, Telugu included", () => {
    expect(replyLanguageName("te")).toContain("Telugu");
    expect(replyLanguageInstruction("te", "")).toContain("app language is Telugu");
    expect(replyLanguageInstruction("pt-BR", "oi")).toContain("Brazilian Portuguese");
  });
});
