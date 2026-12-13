import type {
  AdapterContext,
  GeneratedMedia,
  MediaGenerationInput,
  MediaGenerationProvider,
  MediaVideoJob,
} from "@rakazo/adapter-kit";
import { MediaGenerationError } from "@rakazo/adapter-kit";
import { ATTACHMENT_MAX_BYTES } from "@rakazo/contracts";
import { deadlineSignal, ResponseTooLargeError } from "@rakazo/core";
import { bestEffort } from "@rakazo/logging";
import {
  checkMediaModelId,
  mediaBaseUrl,
  mediaHttpError,
  requestImagesApiImage,
} from "../../../media/images-api.js";
import { mediaPromptSchema, validateGeneratedMedia } from "../../../media/media-generation-provider.js";
import type { ResolveHostname } from "../../../web/web-ssrf.js";
import { readBodyCapped } from "../../../web/web-ssrf.js";

/** FreeLLMAPI bounds a video job to five minutes; allow a little more for the download. */
const VIDEO_DEADLINE_MS = 330_000;

/**
 * FreeLLMAPI (https://github.com/tashfeenahmed/freellmapi): a free router whose model "auto"
 * spreads each request over the free providers that serve it. Images use its OpenAI-style
 * `/images/generations`; video uses `/videos/generations`, which answers with the finished MP4,
 * so a video job completes in one call. Everything it serves is free, so nothing is charged.
 */
export class FreeLlmApiMediaGenerationProvider implements MediaGenerationProvider {
  readonly id = "freellmapi";
  readonly capabilities;
  readonly prices = { imageMicros: 0, videoMicros: 0 };
  private readonly base: string;
  constructor(
    private readonly options: {
      apiKey: string;
      baseUrl: string;
      imageModel?: string;
      videoModel?: string;
      fetch?: typeof fetch;
      resolveHostname?: ResolveHostname;
    },
  ) {
    this.base = mediaBaseUrl(options.baseUrl);
    if (options.imageModel) checkMediaModelId(options.imageModel);
    if (options.videoModel) checkMediaModelId(options.videoModel);
    this.capabilities = {
      images: Boolean(options.imageModel),
      video: Boolean(options.videoModel),
      offline: false,
    };
  }

  generateImage(input: MediaGenerationInput, context: AdapterContext): Promise<GeneratedMedia> {
    if (!this.options.imageModel) throw new MediaGenerationError("unsupported");
    return requestImagesApiImage(
      {
        ...this.options,
        endpoint: `${this.base}/images/generations`,
        model: this.options.imageModel,
        ...input,
        costMicros: () => 0,
      },
      context,
    );
  }

  async generateVideo(input: MediaGenerationInput, context: AdapterContext): Promise<MediaVideoJob> {
    const model = this.options.videoModel;
    if (!model) throw new MediaGenerationError("unsupported");
    const parsed = mediaPromptSchema.safeParse({ prompt: input.prompt });
    if (!parsed.success) throw new MediaGenerationError("invalid_input");
    context.signal.throwIfAborted();
    const signal = deadlineSignal(VIDEO_DEADLINE_MS, context.signal);
    let bytes: Uint8Array;
    try {
      const response = await (this.options.fetch ?? fetch)(`${this.base}/videos/generations`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, prompt: parsed.data.prompt }),
        signal,
        redirect: "error",
      });
      if (!response.ok) {
        void bestEffort("cancel media response", response.body?.cancel());
        throw mediaHttpError(response.status);
      }
      bytes = await readBodyCapped(response, ATTACHMENT_MAX_BYTES, signal);
    } catch (error) {
      context.signal.throwIfAborted();
      if (error instanceof MediaGenerationError) throw error;
      throw new MediaGenerationError(
        error instanceof ResponseTooLargeError ? "output_limit" : "provider_failure",
      );
    }
    const output: GeneratedMedia = { bytes, mimeType: "video/mp4", costMicros: 0 };
    validateGeneratedMedia(output, "video");
    return { id: crypto.randomUUID(), status: "completed", output };
  }

  async pollVideo(id: string): Promise<MediaVideoJob> {
    // Every job finishes inside generateVideo, so there is never one left to poll.
    return { id, status: "failed" };
  }
}
