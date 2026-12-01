import { setTimeout as delay } from "node:timers/promises";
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
import { z } from "zod";
import {
  GENERATED_IMAGE_MIME_TYPES,
  mediaPromptSchema,
  validateGeneratedMedia,
} from "../../../media/media-generation-provider.js";
import { readBodyCapped } from "../../../web/web-ssrf.js";

/** Pollinations' legacy image host: generates without any key, one image per IP at a time. */
export const POLLINATIONS_KEYLESS_URL = "https://image.pollinations.ai";
/** The current API: needs a key, and is the only way to make video. */
export const POLLINATIONS_API_URL = "https://gen.pollinations.ai";
/** The keyless host allows one image every 45 seconds from one IP address. */
export const POLLINATIONS_KEYLESS_INTERVAL_MS = 45_000;
const DEFAULT_IMAGE_MODEL = "flux";
const DEFAULT_VIDEO_MODEL = "alibaba/wan-2.2-fast";
const VIDEO_SECONDS = 4;
const IMAGE_DEADLINE_MS = 170_000;
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_JSON_BYTES = 100_000;
const JOB_ID_PATTERN = /^[\w.-]{1,200}$/;
const CACHED_PREFIX = "cached-";

const job = z.object({ id: z.string().regex(JOB_ID_PATTERN), status: z.string() });

/**
 * When the keyless host may next be asked, shared by every run in this process so concurrent
 * people queue instead of tripping the per-IP limit for each other.
 */
let nextKeylessSlot = 0;

/** Reserves the next keyless slot; returns how long to wait for it. */
function reserveKeylessSlot(intervalMs: number, now = Date.now()): number {
  const start = Math.max(now, nextKeylessSlot);
  nextKeylessSlot = start + intervalMs;
  return start - now;
}

/** Test seam: forget the shared slot. */
export function resetPollinationsSlots() {
  nextKeylessSlot = 0;
}

/** How long Pollinations asked to wait, from Retry-After or its "Retry after 35s" message. */
export function pollinationsRetryAfterMs(response: Response, body: string): number | undefined {
  const header = Number(response.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return header * 1000;
  const match = /retry after (\d+)\s*s/i.exec(body);
  return match ? Number(match[1]) * 1000 : undefined;
}

/**
 * Pollinations.ai media. Without a key, images come from its free keyless host (one image per IP
 * every 45 seconds, shared by everyone on this server, so requests queue and retry), and there is
 * no video. With a key (MEDIA_GENERATION_API_KEY), images and four-second videos come from its
 * current API on that key's balance.
 */
export class PollinationsMediaGenerationProvider implements MediaGenerationProvider {
  readonly id = "pollinations";
  readonly capabilities;
  /** Free to the operator without a key; with one, the free daily budget is what limits use. */
  readonly prices = { imageMicros: 0, videoMicros: 0 };
  private readonly intervalMs: number;
  constructor(
    private readonly options: {
      apiKey?: string;
      imageModel?: string;
      videoModel?: string;
      /** Overrides both hosts; tests point it at a local server. */
      baseUrl?: string;
      /** Spacing between keyless requests from this process. */
      keylessIntervalMs?: number;
      fetch?: typeof fetch;
    } = {},
  ) {
    for (const model of [options.imageModel, options.videoModel])
      if (model && !/^[\w.-]+(?:\/[\w.-]+)*$/.test(model))
        throw new Error("Invalid media model endpoint");
    this.capabilities = { images: true, video: Boolean(options.apiKey), offline: false };
    this.intervalMs = options.apiKey
      ? 0
      : (options.keylessIntervalMs ?? POLLINATIONS_KEYLESS_INTERVAL_MS);
  }

  private get keyed() {
    return Boolean(this.options.apiKey);
  }

  private url(path: string, params: Record<string, string>) {
    const base =
      this.options.baseUrl ?? (this.keyed ? POLLINATIONS_API_URL : POLLINATIONS_KEYLESS_URL);
    const url = new URL(`${base.replace(/\/$/, "")}${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url.href;
  }

  private async send(url: string, context: AdapterContext, headers: Record<string, string> = {}) {
    context.signal.throwIfAborted();
    try {
      return await (this.options.fetch ?? fetch)(url, {
        headers: {
          ...(this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {}),
          ...headers,
        },
        signal: AbortSignal.any([context.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
        redirect: "follow",
      });
    } catch (error) {
      context.signal.throwIfAborted();
      if (error instanceof MediaGenerationError) throw error;
      throw new MediaGenerationError("provider_failure");
    }
  }

  private async bytes(response: Response, context: AdapterContext, limit = ATTACHMENT_MAX_BYTES) {
    try {
      return await readBodyCapped(response, limit, context.signal);
    } catch (error) {
      context.signal.throwIfAborted();
      throw new MediaGenerationError(
        error instanceof ResponseTooLargeError ? "output_limit" : "provider_failure",
      );
    }
  }

  private async fail(response: Response, context: AdapterContext): Promise<never> {
    await response.body?.cancel().catch(() => undefined);
    context.signal.throwIfAborted();
    throw new MediaGenerationError(
      [401, 403].includes(response.status)
        ? "authentication"
        : [402, 429].includes(response.status)
          ? "rate_limit"
          : response.status === 400
            ? "invalid_input"
            : "provider_failure",
    );
  }

  async generateImage(
    input: MediaGenerationInput,
    context: AdapterContext,
  ): Promise<GeneratedMedia> {
    const parsed = mediaPromptSchema.safeParse(input);
    if (!parsed.success) throw new MediaGenerationError("invalid_input");
    const deadline = Date.now() + IMAGE_DEADLINE_MS;
    context = { ...context, signal: deadlineSignal(IMAGE_DEADLINE_MS, context.signal) };
    const seed = String(Math.floor(Math.random() * 1_000_000_000));
    const prompt = encodeURIComponent(parsed.data.prompt);
    const url = this.keyed
      ? this.url(`/image/${prompt}`, {
          model: this.options.imageModel ?? DEFAULT_IMAGE_MODEL,
          width: "1024",
          height: "1024",
          seed,
          nologo: "true",
        })
      : this.url(`/prompt/${prompt}`, { width: "1024", height: "1024", seed, nologo: "true" });
    for (let attempt = 0; attempt < 4; attempt++) {
      if (this.intervalMs) {
        const wait = reserveKeylessSlot(this.intervalMs);
        if (Date.now() + wait > deadline - 20_000) throw new MediaGenerationError("rate_limit");
        if (wait) await delay(wait, undefined, { signal: context.signal });
      }
      const response = await this.send(url, context);
      // The keyless host counts its wait from when the last image finished, not when it began.
      if (this.intervalMs)
        nextKeylessSlot = Math.max(nextKeylessSlot, Date.now() + this.intervalMs);
      if (response.ok) {
        const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (!mimeType || !GENERATED_IMAGE_MIME_TYPES.has(mimeType)) {
          await response.body?.cancel().catch(() => undefined);
          throw new MediaGenerationError("provider_failure");
        }
        const output = {
          bytes: await this.bytes(response, context),
          mimeType: mimeType as GeneratedMedia["mimeType"],
        };
        validateGeneratedMedia(output, "image");
        return output;
      }
      if (response.status >= 500 && attempt < 3 && Date.now() + 5_000 < deadline - 20_000) {
        // The free host has brief outages; one short pause usually clears them.
        await response.body?.cancel().catch(() => undefined);
        await delay(3_000, undefined, { signal: context.signal });
        continue;
      }
      if (response.status !== 402 && response.status !== 429) return this.fail(response, context);
      // Another request from this IP (another server, or one we did not queue) took the slot.
      const body = new TextDecoder().decode(await this.bytes(response, context, MAX_JSON_BYTES));
      const retry = pollinationsRetryAfterMs(response, body) ?? (this.intervalMs || 10_000);
      if (/api key|balance|budget/i.test(body) && !/free limit/i.test(body))
        throw new MediaGenerationError(response.status === 402 ? "authentication" : "rate_limit");
      if (Date.now() + retry > deadline - 20_000) throw new MediaGenerationError("rate_limit");
      nextKeylessSlot = Math.max(nextKeylessSlot, Date.now() + retry);
      if (!this.intervalMs) await delay(retry, undefined, { signal: context.signal });
    }
    throw new MediaGenerationError("rate_limit");
  }

  async generateVideo(
    input: MediaGenerationInput,
    context: AdapterContext,
  ): Promise<MediaVideoJob> {
    if (!this.keyed) throw new MediaGenerationError("unsupported");
    const parsed = mediaPromptSchema.safeParse(input);
    if (!parsed.success) throw new MediaGenerationError("invalid_input");
    const response = await this.send(
      this.url(`/video/${encodeURIComponent(parsed.data.prompt)}`, {
        model: this.options.videoModel ?? DEFAULT_VIDEO_MODEL,
        duration: String(VIDEO_SECONDS),
      }),
      context,
      { Prefer: "respond-async" },
    );
    if (!response.ok) return this.fail(response, context);
    // An identical request already made answers at once with the video itself.
    if (response.headers.get("content-type")?.startsWith("video/mp4")) {
      const output = { bytes: await this.bytes(response, context), mimeType: "video/mp4" } as const;
      validateGeneratedMedia(output, "video");
      return { id: `${CACHED_PREFIX}${Date.now()}`, status: "completed", output };
    }
    const parsedJob = job.safeParse(
      JSON.parse(new TextDecoder().decode(await this.bytes(response, context, MAX_JSON_BYTES))),
    );
    if (!parsedJob.success) throw new MediaGenerationError("provider_failure");
    return { id: parsedJob.data.id, status: "queued" };
  }

  async pollVideo(id: string, context: AdapterContext): Promise<MediaVideoJob> {
    if (!this.keyed) throw new MediaGenerationError("unsupported");
    if (!JOB_ID_PATTERN.test(id) || id.startsWith(CACHED_PREFIX))
      throw new MediaGenerationError("invalid_input");
    const response = await this.send(this.url(`/v1/jobs/${id}`, {}), context);
    if (!response.ok) return this.fail(response, context);
    let parsed: z.infer<typeof job>;
    try {
      parsed = job.parse(
        JSON.parse(new TextDecoder().decode(await this.bytes(response, context, MAX_JSON_BYTES))),
      );
    } catch {
      throw new MediaGenerationError("provider_failure");
    }
    const status = parsed.status.toLowerCase();
    if (["failed", "error", "cancelled", "canceled", "expired"].includes(status))
      return { id, status: "failed" };
    if (!["succeeded", "completed", "success"].includes(status))
      return { id, status: status === "pending" || status === "queued" ? "queued" : "running" };
    const result = await this.send(this.url(`/v1/jobs/${id}/result`, {}), context);
    if (!result.ok) return this.fail(result, context);
    const output = { bytes: await this.bytes(result, context), mimeType: "video/mp4" } as const;
    validateGeneratedMedia(output, "video");
    return { id, status: "completed", output };
  }
}
