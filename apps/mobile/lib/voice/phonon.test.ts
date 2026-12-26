import { afterEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  status: vi.fn(() => ({ available: true, installed: false })),
  installModel: vi.fn(async () => ({ installed: true, language: "en" as const })),
  speak: vi.fn(async () => ({ spoken: true, sampleRate: 24000 })),
  stop: vi.fn(() => true),
  unload: vi.fn(async () => true),
}));
const addEventListener = vi.hoisted(() => vi.fn(() => ({ remove: vi.fn() })));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: () => native,
  EventEmitter: class { addListener = addEventListener; },
}));
import { installPhononEnglish, phononStatus, speakPhononEnglish, stopPhononSpeech, unloadPhonon } from "./phonon";

afterEach(() => vi.clearAllMocks());
describe("Phonon Android bridge", () => {
  it("reports native model state", () => {
    expect(phononStatus()).toMatchObject({ available: true, installed: false });
  });
  it("subscribes to progress only while installing", async () => {
    const listener = vi.fn();
    expect(await installPhononEnglish(listener)).toBe(true);
    expect(addEventListener).toHaveBeenCalledWith("onModelProgress", listener);
    expect(addEventListener.mock.results[0]?.value.remove).toHaveBeenCalled();
  });
  it("sends text to the local native engine", async () => {
    expect(await speakPhononEnglish("Hello from ALLORA")).toBe(true);
    expect(native.speak).toHaveBeenCalledWith("Hello from ALLORA");
  });
  it("forwards stop and unload", async () => {
    stopPhononSpeech();
    await unloadPhonon();
    expect(native.stop).toHaveBeenCalledOnce();
    expect(native.unload).toHaveBeenCalledOnce();
  });
});
