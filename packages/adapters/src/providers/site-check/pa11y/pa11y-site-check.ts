import type { SiteCheckEngine } from "../../../web-projects/site-check-engine.js";

/**
 * Accessibility issues from two rule sets run together (axe and HTML_CodeSniffer). axe gives each
 * issue an impact; the other gives a type, mapped here so both rank the same way.
 */
const MODULE = `
const TYPE_IMPACT = { error: "serious", warning: "moderate", notice: "minor" };
const IMPACTS = new Set(["critical", "serious", "moderate", "minor"]);

export async function run(ctx) {
  if (!ctx.chromePath) throw new Error("no browser was found in this computer");
  const { default: pa11y } = await import("pa11y");
  const result = await pa11y(ctx.url, {
    runners: ["axe", "htmlcs"],
    includeWarnings: true,
    levelCapWhenNeedsReview: "warning",
    timeout: 60000,
    viewport: ctx.viewport,
    chromeLaunchConfig: { executablePath: ctx.chromePath, args: ["--no-sandbox", "--disable-dev-shm-usage"] },
  });
  const seen = new Set();
  const issues = [];
  for (const issue of result.issues ?? []) {
    const key = issue.code + " " + issue.selector;
    if (seen.has(key)) continue;
    seen.add(key);
    // axe returns checks it could not decide (text over an image or SVG) as "incomplete", and pa11y
    // reports them as errors unless capped above, so only a confirmed error keeps the rule's impact.
    const confirmed = issue.type === "error" && IMPACTS.has(issue.runnerExtras?.impact);
    const impact = confirmed ? issue.runnerExtras.impact : (TYPE_IMPACT[issue.type] ?? "minor");
    issues.push({
      code: String(issue.code).slice(0, 300),
      message: String(issue.message).slice(0, 600),
      selector: String(issue.selector || "document").slice(0, 300),
      impact,
    });
  }
  return [{ kind: "accessibility", issues: issues.slice(0, 500) }];
}
`;

export const pa11ySiteCheck: SiteCheckEngine = {
  id: "pa11y",
  provides: ["accessibility"],
  packages: { pa11y: "10.0.0" },
  // The engine drives the computer's browser; its bundled browser download is not needed.
  installEnv: { PUPPETEER_SKIP_DOWNLOAD: "1" },
  module: MODULE,
};
