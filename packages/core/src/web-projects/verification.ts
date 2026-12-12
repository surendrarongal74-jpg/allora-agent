import type {
  AccessibilityResult,
  AuditCategory,
  AuditResult,
  CheckResult,
  ComponentResult,
  DesignResult,
  IssueImpact,
  SmokeResult,
  VerificationCheckKind,
  VerificationThresholds,
  VisualResult,
} from "@rakazo/contracts/web-projects";
import { AUDIT_CATEGORIES, ISSUE_IMPACTS } from "@rakazo/contracts/web-projects";

/** Development servers serve unminified code, so performance starts lenient and the rest strict. */
export const DEFAULT_VERIFICATION_THRESHOLDS = {
  scores: { performance: 50, accessibility: 90, bestPractices: 80, seo: 80 },
  maxConsoleErrors: 0,
  failAtImpact: "serious",
  minSimilarity: 0.9,
} as const satisfies Required<VerificationThresholds>;

export function resolveThresholds(
  thresholds: VerificationThresholds | undefined,
): Required<VerificationThresholds> & { scores: Record<AuditCategory, number> } {
  return {
    scores: { ...DEFAULT_VERIFICATION_THRESHOLDS.scores, ...thresholds?.scores },
    maxConsoleErrors:
      thresholds?.maxConsoleErrors ?? DEFAULT_VERIFICATION_THRESHOLDS.maxConsoleErrors,
    failAtImpact: thresholds?.failAtImpact ?? DEFAULT_VERIFICATION_THRESHOLDS.failAtImpact,
    minSimilarity: thresholds?.minSimilarity ?? DEFAULT_VERIFICATION_THRESHOLDS.minSimilarity,
  };
}

export type CheckStatus = "passed" | "failed" | "error" | "missing";

export type CheckSummary = {
  kind: VerificationCheckKind;
  status: CheckStatus;
  /** One line per problem, worst first, phrased so the next edit can address it. */
  failures: string[];
  /** Scores and counts worth seeing even when the check passed. */
  metrics: Record<string, number | string | null>;
  screenshots: string[];
};

export type VerificationVerdict = "passed" | "failed" | "incomplete";

export type VerificationReport = {
  verdict: VerificationVerdict;
  checks: CheckSummary[];
};

const IMPACT_RANK: Record<IssueImpact, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };

function summarizeSmoke(result: SmokeResult, limits: ReturnType<typeof resolveThresholds>) {
  const failures: string[] = [];
  if (result.status === null) failures.push(`${result.url} did not answer.`);
  else if (result.status >= 400) failures.push(`${result.url} answered HTTP ${result.status}.`);
  if (result.blank) failures.push("The page rendered no visible text or media.");
  for (const error of result.pageErrors) failures.push(`Uncaught error: ${error}`);
  const consoleErrors = result.consoleErrors.length;
  if (consoleErrors > limits.maxConsoleErrors) {
    for (const error of result.consoleErrors.slice(0, 10)) failures.push(`Console error: ${error}`);
  }
  for (const request of result.failedRequests.slice(0, 10)) {
    failures.push(`Request failed: ${request}`);
  }
  for (const step of result.interactions) {
    if (!step.ok) failures.push(`Interaction "${step.step}" failed: ${step.error ?? "no detail"}`);
  }
  return {
    failures,
    metrics: {
      status: result.status,
      loadMs: result.loadMs,
      consoleErrors,
      interactions: result.interactions.length,
    },
    screenshots: result.screenshot ? [result.screenshot] : [],
  };
}

function summarizeAudit(result: AuditResult, limits: ReturnType<typeof resolveThresholds>) {
  const failures: string[] = [];
  for (const category of AUDIT_CATEGORIES) {
    const value = result.scores[category];
    const minimum = limits.scores[category];
    if (value === null) failures.push(`No ${category} score was measured.`);
    else if (value < minimum) {
      const reasons = result.failedAudits
        .filter((audit) => audit.category === category)
        .slice(0, 5)
        .map((audit) => audit.title);
      failures.push(
        `${category} scored ${Math.round(value)}, below ${minimum}${reasons.length ? `: ${reasons.join("; ")}` : "."}`,
      );
    }
  }
  return { failures, metrics: { ...result.scores }, screenshots: [] };
}

function summarizeAccessibility(
  result: AccessibilityResult,
  limits: ReturnType<typeof resolveThresholds>,
) {
  const cutoff = IMPACT_RANK[limits.failAtImpact];
  const sorted = [...result.issues].sort((a, b) => IMPACT_RANK[a.impact] - IMPACT_RANK[b.impact]);
  const blocking = sorted.filter((issue) => IMPACT_RANK[issue.impact] <= cutoff);
  const metrics: Record<string, number> = {};
  for (const impact of ISSUE_IMPACTS) {
    metrics[impact] = result.issues.filter((issue) => issue.impact === impact).length;
  }
  return {
    failures: blocking
      .slice(0, 15)
      .map((issue) => `${issue.impact} ${issue.code} at ${issue.selector}: ${issue.message}`),
    metrics,
    screenshots: [],
  };
}

function summarizeComponents(
  result: ComponentResult,
  limits: ReturnType<typeof resolveThresholds>,
) {
  const failures: string[] = [];
  for (const component of result.results) {
    if (!component.ok)
      failures.push(`${component.name} did not render: ${component.error ?? ""}`.trim());
    else if (component.consoleErrors.length > limits.maxConsoleErrors) {
      failures.push(`${component.name} logged: ${component.consoleErrors[0]}`);
    }
  }
  return {
    failures,
    metrics: { components: result.results.length },
    screenshots: result.results.flatMap((component) =>
      component.screenshot ? [component.screenshot] : [],
    ),
  };
}

function summarizeVisual(result: VisualResult, limits: ReturnType<typeof resolveThresholds>) {
  const failures: string[] = [];
  if (result.similarity < limits.minSimilarity) {
    const areas = result.regions.map((region) => region.area).join(", ");
    failures.push(
      `The render matches the reference ${Math.round(result.similarity * 100)}%, below ${Math.round(limits.minSimilarity * 100)}%${areas ? `. Most different: ${areas}` : "."}`,
    );
  }
  return {
    failures,
    metrics: { similarity: Number(result.similarity.toFixed(4)) },
    screenshots: [result.screenshot, ...(result.diffImage ? [result.diffImage] : [])],
  };
}

function summarizeDesign(result: DesignResult) {
  return {
    failures: result.issues
      .slice(0, 15)
      .map((issue) =>
        issue.file
          ? `${issue.rule} at ${issue.file}${issue.line ? `:${issue.line}` : ""}: ${issue.message}`
          : `${issue.rule}: ${issue.message}`,
      ),
    metrics: { files: result.files, issues: result.issues.length },
    screenshots: [],
  };
}

function summarize(
  result: CheckResult,
  limits: ReturnType<typeof resolveThresholds>,
): Omit<CheckSummary, "kind" | "status"> & { errored?: true } {
  if ("error" in result) {
    return { failures: [result.error], metrics: {}, screenshots: [], errored: true };
  }
  switch (result.kind) {
    case "smoke":
      return summarizeSmoke(result, limits);
    case "audit":
      return summarizeAudit(result, limits);
    case "accessibility":
      return summarizeAccessibility(result, limits);
    case "components":
      return summarizeComponents(result, limits);
    case "visual":
      return summarizeVisual(result, limits);
    case "design":
      return summarizeDesign(result);
  }
}

/**
 * One verdict over every requested check. A check that could not run, or was requested and
 * never reported, makes the verdict incomplete rather than passed: unverified is not verified.
 */
export function aggregateVerification(
  requested: readonly VerificationCheckKind[],
  results: readonly CheckResult[],
  thresholds?: VerificationThresholds,
): VerificationReport {
  const limits = resolveThresholds(thresholds);
  const checks: CheckSummary[] = [];
  for (const kind of new Set(requested)) {
    const matching = results.filter((result) => result.kind === kind);
    if (matching.length === 0) {
      checks.push({
        kind,
        status: "missing",
        failures: [`No engine reported a ${kind} check.`],
        metrics: {},
        screenshots: [],
      });
      continue;
    }
    for (const result of matching) {
      const { errored, ...summary } = summarize(result, limits);
      const status: CheckStatus = errored ? "error" : summary.failures.length ? "failed" : "passed";
      checks.push({ kind, status, ...summary });
    }
  }
  const verdict: VerificationVerdict = checks.some((check) => check.status === "failed")
    ? "failed"
    : checks.some((check) => check.status === "error" || check.status === "missing")
      ? "incomplete"
      : "passed";
  return { verdict, checks };
}

/** A stable key per failure, so successive attempts can tell what was fixed and what is new. */
export function verificationFailureKeys(report: VerificationReport): string[] {
  return report.checks.flatMap((check) =>
    check.failures.map((failure) => `${check.kind}: ${failure.replace(/\d+(\.\d+)?/g, "#")}`),
  );
}
