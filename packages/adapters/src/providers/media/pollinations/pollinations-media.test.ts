import type { AdapterContext } from "@rakazo/adapter-kit";
import { MediaGenerationError } from "@rakazo/adapter-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMediaGenerationProvider } from "../../../media/media-generation-factory.js";
import {
  PollinationsMediaGenerationProvider,
  pollinationsRetryAfterMs,
  resetPollinationsSlots,
} from "./pollinations-media.js";

const context: AdapterContext = {
  spaceId: "space",
  userId: "owner",
  operationId: "op",
  traceId: "trace",
  signal: new AbortController().signal,
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 1, 2, 3]);
const jpeg = () => new Response(JPEG, { headers: { "content-type": "image/jpeg" } });
const freeLimit = () =>
  new Response(
    JSON.stringify({
      status: 402,
      error: { code: "FREE_LIMIT", message: "Free limit reached: Retry after 1s, or get a key" },
    }),
    { status: 402, headers: { "content-type": "application/json" } },
  );

function setup(responses: Response[], options: { apiKey?: string } = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  return {
    fetch,
    provider: new PollinationsMediaGenerationProvider({ ...options, keylessIntervalMs: 0, fetch }),
  };
}

beforeEach(() => resetPollinationsSlots());

describe("Pollinations media generation", () => {
  it("makes an image with no key from the keyless host", async () => {
    const { fetch, provider } = setup([jpeg()]);
    expect(provider.capabilities).toEqual({ images: true, video: false, offline: false });
    expect(provider.prices).toEqual({ imageMicros: 0, videoMicros: 0 });
    const output = await provider.generateImage({ prompt: "a red fox in snow" }, context);
    expect(output.mimeType).toBe("image/jpeg");
    expect(Array.from(output.bytes)).toEqual(Array.from(JPEG));
    const [url, init] = fetch.mock.calls[0]!;
    const sent = new URL(String(url));
    expect(sent.origin).toBe("https://image.pollinations.ai");
    expect(decodeURIComponent(sent.pathname)).toBe("/prompt/a red fox in snow");
    expect(sent.searchParams.get("nologo")).toBe("true");
    expect(sent.searchParams.get("seed")).toMatch(/^\d+$/);
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
  });

  it("waits out the shared free limit and tries again", async () => {
    const { fetch, provider } = setup([freeLimit(), jpeg()]);
    const output = await provider.generateImage({ prompt: "a lighthouse" }, context);
    expect(output.mimeType).toBe("image/jpeg");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refuses an answer that is not an image", async () => {
    const { provider } = setup([
      new Response("<html>oops</html>", { headers: { "content-type": "text/html" } }),
    ]);
    await expect(provider.generateImage({ prompt: "x" }, context)).rejects.toEqual(
      new MediaGenerationError("provider_failure"),
    );
  });

  it("has no video without a key", async () => {
    const { fetch, provider } = setup([]);
    await expect(provider.generateVideo({ prompt: "a boat" }, context)).rejects.toEqual(
      new MediaGenerationError("unsupported"),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the current API with a key, for images and video jobs", async () => {
    const { fetch, provider } = setup(
      [
        jpeg(),
        new Response(JSON.stringify({ id: "job_1", status: "pending" }), {
          status: 202,
          headers: { "content-type": "application/json" },
        }),
        new Response(JSON.stringify({ id: "job_1", status: "succeeded" })),
        new Response(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]), {
          headers: { "content-type": "video/mp4" },
        }),
      ],
      { apiKey: "sk_test" },
    );
    expect(provider.capabilities.video).toBe(true);
    await provider.generateImage({ prompt: "a cat" }, context);
    const [imageUrl, imageInit] = fetch.mock.calls[0]!;
    expect(String(imageUrl)).toMatch(/^https:\/\/gen\.pollinations\.ai\/image\/a%20cat\?/);
    expect(new Headers(imageInit?.headers).get("authorization")).toBe("Bearer sk_test");

    expect(await provider.generateVideo({ prompt: "a boat" }, context)).toEqual({
      id: "job_1",
      status: "queued",
    });
    const [, videoInit] = fetch.mock.calls[1]!;
    expect(new Headers(videoInit?.headers).get("prefer")).toBe("respond-async");
    const done = await provider.pollVideo("job_1", context);
    expect(done.status).toBe("completed");
    expect(String(fetch.mock.calls[3]![0])).toBe(
      "https://gen.pollinations.ai/v1/jobs/job_1/result",
    );
  });

  it("reads how long to wait from the header or the message", () => {
    expect(
      pollinationsRetryAfterMs(new Response(null, { headers: { "retry-after": "7" } }), ""),
    ).toBe(7000);
    expect(pollinationsRetryAfterMs(new Response(null), "Retry after 35s, or get a key")).toBe(
      35_000,
    );
    expect(pollinationsRetryAfterMs(new Response(null), "nope")).toBeUndefined();
  });

  it("is chosen by MEDIA_GENERATION_PROVIDER=pollinations with no key or model", () => {
    const keyless = createMediaGenerationProvider({ MEDIA_GENERATION_PROVIDER: "pollinations" });
    expect(keyless?.id).toBe("pollinations");
    expect(keyless?.capabilities.video).toBe(false);
    expect(
      createMediaGenerationProvider({
        MEDIA_GENERATION_PROVIDER: "pollinations",
        MEDIA_GENERATION_API_KEY: "sk_test",
      })?.capabilities.video,
    ).toBe(true);
    expect(() =>
      createMediaGenerationProvider({
        MEDIA_GENERATION_PROVIDER: "pollinations",
        MEDIA_GENERATION_KEYLESS_INTERVAL_SECONDS: "soon",
      }),
    ).toThrow("MEDIA_GENERATION_KEYLESS_INTERVAL_SECONDS");
  });
});
