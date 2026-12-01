import { describe, expect, it } from "vitest";
import { resetsIn } from "./free-usage";

describe("resetsIn", () => {
  const now = Date.UTC(2026, 10, 29, 12, 0);
  it("says hours when the reset is an hour or more away", () => {
    expect(resetsIn(new Date(now + 5.4 * 3_600_000).toISOString(), now)).toEqual({
      value: 5,
      unit: "h",
    });
  });
  it("says minutes under an hour, never zero", () => {
    expect(resetsIn(new Date(now + 20 * 60_000).toISOString(), now)).toEqual({
      value: 20,
      unit: "min",
    });
    expect(resetsIn(new Date(now - 1000).toISOString(), now)).toEqual({ value: 1, unit: "min" });
  });
});
