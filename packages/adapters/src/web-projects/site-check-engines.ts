import { lighthouseSiteCheck } from "../providers/site-check/lighthouse/lighthouse-site-check.js";
import { pa11ySiteCheck } from "../providers/site-check/pa11y/pa11y-site-check.js";
import { playwrightSiteCheck } from "../providers/site-check/playwright/playwright-site-check.js";
import type { SiteCheckEngine } from "./site-check-engine.js";

/** In preference order: the first engine providing a kind answers it. */
export const siteCheckEngines: readonly SiteCheckEngine[] = [
  playwrightSiteCheck,
  lighthouseSiteCheck,
  pa11ySiteCheck,
];
