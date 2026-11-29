import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  DEFAULT_FREE_MODEL_LIMITS,
  evaluateFreeModelUsage,
  freeModelLimitError,
  freeModelLimits,
  parseFreeModelLimitError,
} from "./free-model-limits.js";

const now = new Date("2026-11-29T12:00:00.000Z");
const limits = { dailyRequests: 10, dailyTokens: 1000, burstRequests: 3, burstSeconds: 60 };
const idle = {
  dailyRequests: 0,
  dailyTokens: 0,
  oldestDailyAt: null,
  burstRequests: 0,
  oldestBurstAt: null,
};

describe("freeModelLimits", () => {
  it("is off unless the operator turns it on", () => {
    expect(freeModelLimits({})).toBeNull();
    expect(freeModelLimits({ RAKAZO_FREE_MODEL_LIMITS: "1" })).toEqual(DEFAULT_FREE_MODEL_LIMITS);
  });

  it("reads the operator's numbers and rejects a typo instead of guessing", () => {
    expect(
      freeModelLimits({
        RAKAZO_FREE_MODEL_LIMITS: "on",
        RAKAZO_FREE_MODEL_DAILY_REQUESTS: "50",
        RAKAZO_FREE_MODEL_DAILY_TOKENS: "0",
      }),
    ).toMatchObject({ dailyRequests: 50, dailyTokens: 0 });
    expect(() =>
      freeModelLimits({ RAKAZO_FREE_MODEL_LIMITS: "1", RAKAZO_FREE_MODEL_BURST_REQUESTS: "-2" }),
    ).toThrow("RAKAZO_FREE_MODEL_BURST_REQUESTS");
  });
});

describe("evaluateFreeModelUsage", () => {
  it("allows calls under every limit", () => {
    expect(evaluateFreeModelUsage(idle, limits, now)).toMatchObject({
      allowed: true,
      dailyResetsAt: null,
    });
  });

  it("stops at the daily request cap until the oldest call leaves the 24 hours", () => {
    const oldest = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    const result = evaluateFreeModelUsage(
      { ...idle, dailyRequests: 10, oldestDailyAt: oldest },
      limits,
      now,
    );
    expect(result).toMatchObject({ allowed: false, reached: "daily" });
    expect(result.resetsAt?.getTime()).toBe(oldest.getTime() + DAY_MS);
  });

  it("stops at the daily token cap, and ignores tokens when that cap is off", () => {
    const usage = { ...idle, dailyRequests: 2, dailyTokens: 1500, oldestDailyAt: now };
    expect(evaluateFreeModelUsage(usage, limits, now).reached).toBe("daily");
    expect(evaluateFreeModelUsage(usage, { ...limits, dailyTokens: 0 }, now).allowed).toBe(true);
  });

  it("stops a burst until its oldest call leaves the burst window", () => {
    const oldest = new Date(now.getTime() - 20_000);
    const result = evaluateFreeModelUsage(
      { ...idle, dailyRequests: 3, burstRequests: 3, oldestDailyAt: oldest, oldestBurstAt: oldest },
      limits,
      now,
    );
    expect(result).toMatchObject({ allowed: false, reached: "burst" });
    expect(result.resetsAt?.getTime()).toBe(oldest.getTime() + 60_000);
  });
});

describe("free model limit error", () => {
  it("round-trips the limit and its reset time, and ignores other errors", () => {
    const resetsAt = new Date("2026-11-30T03:15:00.000Z");
    expect(parseFreeModelLimitError(freeModelLimitError("daily", resetsAt))).toEqual({
      kind: "daily",
      resetsAt,
    });
    expect(parseFreeModelLimitError("429: rate limited")).toBeUndefined();
  });
});
