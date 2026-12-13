import type { MediaGenerationProvider } from "@rakazo/adapter-kit";
import { FreeLlmApiMediaGenerationProvider } from "../providers/media/freellmapi/freellmapi-media.js";
import { OpenAIMediaGenerationProvider } from "../providers/media/openai/openai-media.js";
import { OpenRouterMediaGenerationProvider } from "../providers/media/openrouter/openrouter-media.js";
import { PollinationsMediaGenerationProvider } from "../providers/media/pollinations/pollinations-media.js";
import {
  FakeMediaGenerationProvider,
  FalMediaGenerationProvider,
} from "./media-generation-provider.js";

export function createMediaGenerationProvider(
  env: NodeJS.ProcessEnv = process.env,
): MediaGenerationProvider | undefined {
  const kind = env.MEDIA_GENERATION_PROVIDER?.trim().toLowerCase();
  if (!kind || kind === "disabled") return undefined;
  if (kind === "fake") return new FakeMediaGenerationProvider();
  if (kind === "pollinations") {
    // Free images with no key; a key adds video and lifts the keyless host's per-IP pace.
    const interval = env.MEDIA_GENERATION_KEYLESS_INTERVAL_SECONDS?.trim();
    return new PollinationsMediaGenerationProvider({
      apiKey: env.MEDIA_GENERATION_API_KEY?.trim() || undefined,
      imageModel: env.MEDIA_GENERATION_IMAGE_MODEL?.trim() || undefined,
      videoModel: env.MEDIA_GENERATION_VIDEO_MODEL?.trim() || undefined,
      baseUrl: env.MEDIA_GENERATION_BASE_URL?.trim() || undefined,
      ...(interval ? { keylessIntervalMs: keylessIntervalMs(interval) } : {}),
    });
  }
  if (kind !== "fal" && kind !== "openai" && kind !== "openrouter" && kind !== "freellmapi")
    throw new Error("Unknown media generation provider");
  const apiKey = env.MEDIA_GENERATION_API_KEY?.trim();
  const imageModel = env.MEDIA_GENERATION_IMAGE_MODEL?.trim();
  const videoModel = env.MEDIA_GENERATION_VIDEO_MODEL?.trim();
  // Blank means the provider's own default, so one provider's URL never reaches another.
  const baseUrl = env.MEDIA_GENERATION_BASE_URL?.trim() || undefined;
  if (!apiKey || (!imageModel && !videoModel))
    throw new Error("Media generation requires credentials and at least one model");
  if (kind === "freellmapi") {
    // The free router beside the server; its own address unless one is given.
    return new FreeLlmApiMediaGenerationProvider({
      apiKey,
      baseUrl: baseUrl ?? "http://freellmapi:3001/v1",
      imageModel,
      videoModel,
    });
  }
  if (kind === "openai") {
    if (videoModel || !imageModel)
      throw new Error("This media generation provider makes images only; set an image model");
    return new OpenAIMediaGenerationProvider({ apiKey, imageModel, baseUrl });
  }
  if (kind === "openrouter")
    return new OpenRouterMediaGenerationProvider({ apiKey, imageModel, videoModel, baseUrl });
  return new FalMediaGenerationProvider({ apiKey, imageModel, videoModel, baseUrl });
}

function keylessIntervalMs(raw: string): number {
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds < 0)
    throw new Error("MEDIA_GENERATION_KEYLESS_INTERVAL_SECONDS must be a number of seconds");
  return seconds * 1000;
}
