import type { SiteCheckEngine } from "../../../web-projects/site-check-engine.js";

/** Performance, accessibility, best-practice and search scores for the page, as a desktop visit. */
const MODULE = `
const CATEGORIES = { performance: "performance", accessibility: "accessibility", "best-practices": "bestPractices", seo: "seo" };

export async function run(ctx) {
  const { default: lighthouse } = await import("lighthouse");
  const launcher = await import("chrome-launcher");
  const chrome = await launcher.launch({
    chromePath: ctx.chromePath,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
  try {
    const result = await lighthouse(
      ctx.url,
      { port: chrome.port, output: "json", logLevel: "error", onlyCategories: Object.keys(CATEGORIES) },
      {
        extends: "lighthouse:default",
        settings: {
          formFactor: "desktop",
          screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
          throttlingMethod: "provided",
        },
      },
    );
    const lhr = result?.lhr;
    if (!lhr) throw new Error("no report");
    if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
    const scores = {};
    const failedAudits = [];
    for (const [id, key] of Object.entries(CATEGORIES)) {
      const category = lhr.categories[id];
      scores[key] = category && category.score !== null ? Math.round(category.score * 100) : null;
      for (const ref of category?.auditRefs ?? []) {
        const audit = lhr.audits[ref.id];
        if (!audit || ref.weight === 0 || audit.score === null || audit.score >= 0.9) continue;
        failedAudits.push({ id: ref.id, title: String(audit.title).slice(0, 300), category: key, score: audit.score });
      }
    }
    failedAudits.sort((a, b) => a.score - b.score);
    return [{ kind: "audit", scores, failedAudits: failedAudits.slice(0, 60) }];
  } finally {
    await chrome.kill();
  }
}
`;

export const lighthouseSiteCheck: SiteCheckEngine = {
  id: "lighthouse",
  provides: ["audit"],
  packages: { lighthouse: "13.8.0", "chrome-launcher": "1.2.3" },
  module: MODULE,
};
