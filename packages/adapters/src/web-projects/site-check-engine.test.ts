import { expect, it } from "vitest";
import type { SiteCheckEngine } from "./site-check-engine.js";
import {
  parseRunnerOutput,
  planEngines,
  RUNNER_RESULT_MARKER,
  toolchainKey,
} from "./site-check-engine.js";
import { siteCheckEngines } from "./site-check-engines.js";

const engine = (
  id: string,
  provides: SiteCheckEngine["provides"],
  version = "1.0.0",
): SiteCheckEngine => ({
  id,
  provides,
  packages: { [`${id}-pkg`]: version },
  module: "export async function run() { return []; }",
});

it("gives each kind to the first engine that provides it and skips engines nobody needs", () => {
  const browser = engine("browser", ["smoke", "components"]);
  const scores = engine("scores", ["audit", "smoke"]);
  const rules = engine("rules", ["accessibility"]);
  expect(planEngines([browser, scores, rules], ["audit", "smoke", "audit"])).toEqual([
    { engine: scores, kinds: ["audit"] },
    { engine: browser, kinds: ["smoke"] },
  ]);
});

it("every check kind but the visual comparison has a registered engine", () => {
  const provided = new Set(siteCheckEngines.flatMap((entry) => entry.provides));
  expect([...provided].sort()).toEqual(["accessibility", "audit", "components", "smoke"]);
});

it("changes the toolchain key when a pinned version changes, whatever the order", () => {
  const a = engine("a", ["smoke"]);
  const b = engine("b", ["audit"]);
  expect(toolchainKey([a, b])).toBe(toolchainKey([b, a]));
  expect(toolchainKey([a, b])).not.toBe(toolchainKey([engine("a", ["smoke"], "1.0.1"), b]));
});

it("reads results after the marker and turns an unreadable result into an error for its kind", () => {
  const output = `npm warn noise\n${RUNNER_RESULT_MARKER}${JSON.stringify({
    checks: [
      { kind: "accessibility", issues: [] },
      { kind: "audit", scores: "broken" },
      { kind: "unknown" },
    ],
  })}\n`;
  expect(parseRunnerOutput(output)).toEqual([
    { kind: "accessibility", issues: [] },
    { kind: "audit", error: "The engine returned an unreadable result." },
  ]);
  expect(() => parseRunnerOutput("crashed before printing")).toThrow(/no result/);
});
