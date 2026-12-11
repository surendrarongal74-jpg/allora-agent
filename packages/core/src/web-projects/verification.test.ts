import type { CheckResult } from "@rakazo/contracts/web-projects";
import { describe, expect, it } from "vitest";
import { aggregateVerification, verificationFailureKeys } from "./verification.js";

const cleanSmoke: CheckResult = {
  kind: "smoke",
  url: "http://localhost:5173/",
  status: 200,
  loadMs: 420,
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  blank: false,
  screenshot: "out/page.png",
  interactions: [{ step: "click #start", ok: true }],
};

const audit = (
  scores: Partial<Record<"performance" | "accessibility" | "bestPractices" | "seo", number | null>>,
): CheckResult => ({
  kind: "audit",
  scores: { performance: 90, accessibility: 95, bestPractices: 92, seo: 91, ...scores },
  failedAudits: [
    { id: "color-contrast", title: "Low contrast text", category: "accessibility", score: 0 },
  ],
});

describe("aggregateVerification", () => {
  it("passes only when every requested check reports and meets its threshold", () => {
    const report = aggregateVerification(["smoke", "audit"], [cleanSmoke, audit({})]);
    expect(report.verdict).toBe("passed");
    expect(report.checks.map((check) => check.status)).toEqual(["passed", "passed"]);
    expect(report.checks[0]!.screenshots).toEqual(["out/page.png"]);
  });

  it("fails an audit category below its threshold and names the audits behind it", () => {
    const report = aggregateVerification(["audit"], [audit({ accessibility: 70 })]);
    expect(report.verdict).toBe("failed");
    expect(report.checks[0]!.failures).toEqual([
      "accessibility scored 70, below 90: Low contrast text",
    ]);
  });

  it("lets a caller relax a threshold", () => {
    const report = aggregateVerification(["audit"], [audit({ performance: 40 })], {
      scores: { performance: 30 },
    });
    expect(report.verdict).toBe("passed");
  });

  it("is incomplete, not passed, when a check could not run or never reported", () => {
    const errored = aggregateVerification(
      ["smoke", "accessibility"],
      [cleanSmoke, { kind: "accessibility", error: "no browser" }],
    );
    expect(errored.verdict).toBe("incomplete");
    const missing = aggregateVerification(["smoke", "components"], [cleanSmoke]);
    expect(missing.verdict).toBe("incomplete");
    expect(missing.checks[1]).toMatchObject({ kind: "components", status: "missing" });
  });

  it("prefers failed over incomplete so the agent fixes what it can see", () => {
    const report = aggregateVerification(
      ["smoke", "audit"],
      [
        { ...cleanSmoke, blank: true },
        { kind: "audit", error: "timed out" },
      ],
    );
    expect(report.verdict).toBe("failed");
  });

  it("fails a smoke test on errors, blank pages, failed requests and broken interactions", () => {
    const report = aggregateVerification(
      ["smoke"],
      [
        {
          ...cleanSmoke,
          status: 500,
          blank: true,
          consoleErrors: ["Warning: each child needs a key"],
          pageErrors: ["TypeError: x is undefined"],
          failedRequests: ["404 http://localhost:5173/logo.svg"],
          interactions: [{ step: "click #buy", ok: false, error: "not found" }],
        },
      ],
    );
    expect(report.checks[0]!.failures).toEqual([
      "http://localhost:5173/ answered HTTP 500.",
      "The page rendered no visible text or media.",
      "Uncaught error: TypeError: x is undefined",
      "Console error: Warning: each child needs a key",
      "Request failed: 404 http://localhost:5173/logo.svg",
      'Interaction "click #buy" failed: not found',
    ]);
  });

  it("fails accessibility only at or above the impact cutoff, worst first", () => {
    const issues: CheckResult = {
      kind: "accessibility",
      issues: [
        {
          code: "region",
          message: "Content outside landmarks",
          selector: "div",
          impact: "moderate",
        },
        { code: "image-alt", message: "Images need alt text", selector: "img", impact: "critical" },
        { code: "label", message: "Inputs need labels", selector: "input", impact: "serious" },
      ],
    };
    const strict = aggregateVerification(["accessibility"], [issues]);
    expect(strict.checks[0]!.failures.map((failure) => failure.split(" ")[1])).toEqual([
      "image-alt",
      "label",
    ]);
    expect(strict.checks[0]!.metrics).toEqual({ critical: 1, serious: 1, moderate: 1, minor: 0 });
    const lenient = aggregateVerification(["accessibility"], [issues], {
      failAtImpact: "critical",
    });
    expect(lenient.checks[0]!.failures).toHaveLength(1);
  });

  it("fails a visual comparison below the similarity floor and names where it differs", () => {
    const report = aggregateVerification(
      ["visual"],
      [
        {
          kind: "visual",
          reference: "reference.png",
          screenshot: "out/page.png",
          similarity: 0.72,
          regions: [{ area: "top-center", mismatch: 0.6 }],
        },
      ],
    );
    expect(report.checks[0]!.failures).toEqual([
      "The render matches the reference 72%, below 90%. Most different: top-center",
    ]);
  });
});

it("keys failures without their numbers so a changed score is the same failure", () => {
  const first = aggregateVerification(["audit"], [audit({ seo: 60 })]);
  const second = aggregateVerification(["audit"], [audit({ seo: 70 })]);
  expect(verificationFailureKeys(first)).toEqual(verificationFailureKeys(second));
});
