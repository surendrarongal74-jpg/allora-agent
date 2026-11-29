import { describe, expect, it } from "vitest";
import {
  DEFAULT_FREE_USAGE_BUDGET,
  evaluateFreeUsage,
  formatResetsIn,
  freeUsageBudget,
  freeUsageCredits,
  freeUsageDay,
  freeUsageLimitError,
  freeUsageMediaRefusal,
  parseFreeUsageLimitError,
} from "./free-usage-budget.js";

const now = new Date("2026-11-29T12:00:00.000Z");
const budget = {
  dailyCredits: 100,
  tokensPerCredit: 1000,
  imageCredits: 10,
  videoCredits: 50,
  warnPercent: 10,
  resetHourUtc: 0,
};
const idle = { tokens: 0, images: 0, videos: 0 };

describe("freeUsageBudget", () => {
  it("is off unless the operator turns it on, and the older switch still works", () => {
    expect(freeUsageBudget({})).toBeNull();
    expect(freeUsageBudget({ RAKAZO_FREE_USAGE_LIMITS: "1" })).toEqual(DEFAULT_FREE_USAGE_BUDGET);
    expect(freeUsageBudget({ RAKAZO_FREE_MODEL_LIMITS: "on" })).toEqual(DEFAULT_FREE_USAGE_BUDGET);
    expect(
      freeUsageBudget({ RAKAZO_FREE_USAGE_LIMITS: "0", RAKAZO_FREE_MODEL_LIMITS: "1" }),
    ).toBeNull();
  });

  it("reads the operator's numbers and rejects a typo instead of guessing", () => {
    expect(
      freeUsageBudget({
        RAKAZO_FREE_USAGE_LIMITS: "true",
        RAKAZO_FREE_DAILY_CREDITS: "500",
        RAKAZO_FREE_IMAGE_CREDITS: "0",
        RAKAZO_FREE_USAGE_RESET_HOUR_UTC: "18",
      }),
    ).toMatchObject({ dailyCredits: 500, imageCredits: 0, resetHourUtc: 18 });
    expect(() =>
      freeUsageBudget({ RAKAZO_FREE_USAGE_LIMITS: "1", RAKAZO_FREE_DAILY_CREDITS: "-2" }),
    ).toThrow("RAKAZO_FREE_DAILY_CREDITS");
    expect(() =>
      freeUsageBudget({ RAKAZO_FREE_USAGE_LIMITS: "1", RAKAZO_FREE_USAGE_WARN_PERCENT: "120" }),
    ).toThrow("RAKAZO_FREE_USAGE_WARN_PERCENT");
  });
});

describe("freeUsageDay", () => {
  it("runs from the last reset hour to the next", () => {
    expect(freeUsageDay(now, 0)).toEqual({
      start: new Date("2026-11-29T00:00:00.000Z"),
      resetsAt: new Date("2026-11-30T00:00:00.000Z"),
    });
    expect(freeUsageDay(now, 18)).toEqual({
      start: new Date("2026-11-28T18:00:00.000Z"),
      resetsAt: new Date("2026-11-29T18:00:00.000Z"),
    });
  });
});

describe("evaluateFreeUsage", () => {
  it("spends one budget across chat, images and videos", () => {
    expect(freeUsageCredits({ tokens: 20_500, images: 2, videos: 1 }, budget)).toEqual({
      chat: 21,
      images: 20,
      videos: 50,
      total: 91,
    });
  });

  it("reports the share left and when it resets", () => {
    expect(evaluateFreeUsage(idle, budget, now)).toMatchObject({
      allowed: true,
      percentLeft: 100,
      low: false,
      usedCredits: 0,
      resetsAt: new Date("2026-11-30T00:00:00.000Z"),
    });
  });

  it("warns at the operator's level", () => {
    const standing = evaluateFreeUsage({ tokens: 91_000, images: 0, videos: 0 }, budget, now);
    expect(standing).toMatchObject({ allowed: true, percentLeft: 9, low: true });
  });

  it("refuses model calls once nothing is left", () => {
    expect(evaluateFreeUsage({ tokens: 60_000, images: 4, videos: 0 }, budget, now)).toMatchObject({
      allowed: false,
      percentLeft: 0,
      usedCredits: 100,
    });
  });

  it("needs a whole image's or video's price left, while chat can use the last credits", () => {
    const tally = { tokens: 60_000, images: 0, videos: 0 };
    expect(evaluateFreeUsage(tally, budget, now, "model").allowed).toBe(true);
    expect(evaluateFreeUsage(tally, budget, now, "image").allowed).toBe(true);
    expect(evaluateFreeUsage(tally, budget, now, "video").allowed).toBe(false);
  });
});

describe("free usage errors", () => {
  it("round-trips the run error, and still reads what older servers recorded", () => {
    const resetsAt = new Date("2026-11-30T00:00:00.000Z");
    expect(parseFreeUsageLimitError(freeUsageLimitError(resetsAt))).toEqual({ resetsAt });
    expect(
      parseFreeUsageLimitError(
        "Free model limit reached (daily, resets 2026-11-30T00:00:00.000Z).",
      ),
    ).toEqual({ resetsAt });
    expect(parseFreeUsageLimitError("Rate limit exceeded")).toBeUndefined();
  });

  it("says how long until the reset", () => {
    expect(formatResetsIn(new Date(now.getTime() + 12 * 3_600_000), now)).toBe("12 h");
    expect(formatResetsIn(new Date(now.getTime() + 80 * 60_000), now)).toBe("1 h 20 min");
    expect(formatResetsIn(new Date(now.getTime() + 15 * 60_000), now)).toBe("15 min");
    expect(freeUsageMediaRefusal("video", new Date(now.getTime() + 2 * 3_600_000), now)).toContain(
      "resets in 2 h",
    );
  });
});
