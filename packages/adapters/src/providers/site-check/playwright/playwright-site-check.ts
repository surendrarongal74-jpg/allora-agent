import type { SiteCheckEngine } from "../../../web-projects/site-check-engine.js";

/**
 * Loads the page in a real browser: answers, renders something, logs no errors, survives the
 * scripted interactions, and is screenshotted. Also renders each component example on its own,
 * from the project's preview page or a component workshop's `index.json`.
 */
const MODULE = String.raw`
import { mkdir } from "node:fs/promises";

const clip = (value) => String(value ?? "").slice(0, 500);

/** A page that keeps a connection open never goes network-idle; only that wait may time out. */
async function settle(page, timeout) {
  try {
    await page.waitForLoadState("networkidle", { timeout });
  } catch (error) {
    if (error?.name !== "TimeoutError") throw error;
  }
}

/** The screenshot's path, or null when the page could not be captured. */
async function capture(page, path, fullPage) {
  try {
    await page.screenshot({ path, fullPage });
    return path;
  } catch {
    return null;
  }
}

export async function browserPath() {
  const { chromium } = await import("playwright-core");
  return chromium.executablePath();
}

function collect(page) {
  const seen = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on("console", (message) => {
    if (message.type() === "error" && seen.consoleErrors.length < 100) seen.consoleErrors.push(clip(message.text()));
  });
  page.on("pageerror", (error) => seen.pageErrors.length < 100 && seen.pageErrors.push(clip(error.message)));
  page.on("requestfailed", (request) => {
    if (seen.failedRequests.length < 100) seen.failedRequests.push(clip(request.method() + " " + request.url() + " " + (request.failure()?.errorText ?? "")));
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && seen.failedRequests.length < 100) seen.failedRequests.push(clip(response.status() + " " + response.url()));
  });
  return seen;
}

async function interact(page, step) {
  const label = step.label || [step.action, step.selector, step.text ?? step.value ?? step.key ?? step.url].filter(Boolean).join(" ");
  const timeout = 5000;
  try {
    switch (step.action) {
      case "click": await page.locator(step.selector).first().click({ timeout }); break;
      case "fill": await page.locator(step.selector).first().fill(step.value ?? "", { timeout }); break;
      case "press": await page.keyboard.press(step.key); break;
      case "goto": await page.goto(new URL(step.url, page.url()).href, { waitUntil: "load", timeout: 30000 }); break;
      case "expect_visible": await page.locator(step.selector).first().waitFor({ state: "visible", timeout }); break;
      case "expect_text": await page.getByText(step.text).first().waitFor({ state: "visible", timeout }); break;
      default: throw new Error("unknown action " + step.action);
    }
    await settle(page, timeout);
    return { step: clip(label), ok: true };
  } catch (error) {
    return { step: clip(label), ok: false, error: clip(error.message.split("\n")[0]) };
  }
}

async function smoke(browser, ctx) {
  const page = await browser.newPage({ viewport: ctx.viewport });
  const seen = collect(page);
  let status = null;
  let loadMs = null;
  const started = Date.now();
  try {
    const response = await page.goto(ctx.url, { waitUntil: "load", timeout: 30000 });
    await settle(page, 10000);
    status = response ? response.status() : null;
    loadMs = Date.now() - started;
  } catch (error) {
    seen.pageErrors.push(clip("Navigation failed: " + error.message.split("\n")[0]));
  }
  let blank = true;
  try {
    blank = await page.evaluate(() => {
      const body = document.body;
      if (!body) return true;
      return !body.innerText.trim() && !body.querySelector("img,svg,canvas,video,picture,input,button,iframe");
    });
  } catch (error) {
    seen.pageErrors.push(clip("Could not read the page: " + error.message.split("\n")[0]));
  }
  const screenshot = (await capture(page, ctx.outDir + "/page.png", !ctx.viewportOnly)) ?? undefined;
  const interactions = [];
  for (const step of ctx.interactions ?? []) interactions.push(await interact(page, step));
  if (interactions.length) await capture(page, ctx.outDir + "/page-after.png", true);
  let title = "";
  try {
    title = await page.title();
  } catch (error) {
    seen.pageErrors.push(clip("Could not read the title: " + error.message.split("\n")[0]));
  }
  await page.close();
  return { kind: "smoke", url: ctx.url, status, loadMs, title: clip(title), ...seen, blank, screenshot, interactions };
}

async function storyList(browser, ctx) {
  const base = ctx.previewUrl.replace(/\/[^/]*$/, "");
  // A plain preview page has no workshop index; only a workshop answers it with JSON.
  let workshop = null;
  try {
    const response = await fetch(base + "/index.json");
    if (response.ok) workshop = await response.json();
  } catch (error) {
    if (!(error instanceof SyntaxError) && error?.name !== "TypeError") throw error;
  }
  if (workshop && workshop.entries) {
    return Object.values(workshop.entries)
      .filter((entry) => entry.type === "story")
      .map((entry) => ({ name: entry.title + "/" + entry.name, url: base + "/iframe.html?viewMode=story&id=" + encodeURIComponent(entry.id), root: "#storybook-root" }));
  }
  const page = await browser.newPage();
  try {
    await page.goto(ctx.previewUrl, { waitUntil: "load", timeout: 30000 });
    const names = await page.waitForFunction((key) => window[key], ctx.storiesGlobal, { timeout: 10000 }).then((handle) => handle.jsonValue());
    return names.map((name) => ({ name, url: ctx.previewUrl + "?story=" + encodeURIComponent(name), root: "#root" }));
  } finally {
    await page.close();
  }
}

async function components(browser, ctx) {
  const stories = (await storyList(browser, ctx)).slice(0, 50);
  if (stories.length === 0) throw new Error("The preview lists no component examples. Add *.stories.tsx files.");
  await mkdir(ctx.outDir + "/components", { recursive: true });
  const results = [];
  for (const story of stories) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const seen = collect(page);
    const screenshot = ctx.outDir + "/components/" + story.name.replace(/[^A-Za-z0-9_-]+/g, "-") + ".png";
    try {
      await page.goto(story.url, { waitUntil: "load", timeout: 30000 });
      await settle(page, 10000);
      const rendered = await page.evaluate((selector) => {
        const root = document.querySelector(selector);
        return Boolean(root && (root.childElementCount > 0 || root.textContent.trim()));
      }, story.root);
      const captured = await capture(page, screenshot, false);
      const errors = [...seen.pageErrors, ...seen.consoleErrors];
      results.push({
        name: clip(story.name),
        ok: rendered && seen.pageErrors.length === 0,
        ...(rendered ? (seen.pageErrors.length ? { error: seen.pageErrors[0] } : {}) : { error: "rendered nothing" }),
        consoleErrors: errors.slice(0, 20),
        ...(captured ? { screenshot: captured } : {}),
      });
    } catch (error) {
      results.push({ name: clip(story.name), ok: false, error: clip(error.message.split("\n")[0]), consoleErrors: seen.consoleErrors });
    } finally {
      await page.close();
    }
  }
  return { kind: "components", results };
}

export async function run(ctx) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath: ctx.chromePath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    const results = [];
    if (ctx.kinds.includes("smoke")) results.push(await smoke(browser, ctx));
    if (ctx.kinds.includes("components")) {
      try {
        results.push(await components(browser, ctx));
      } catch (error) {
        results.push({ kind: "components", error: clip(error.message.split("\n")[0]) });
      }
    }
    return results;
  } finally {
    await browser.close();
  }
}
`;

export const playwrightSiteCheck: SiteCheckEngine = {
  id: "playwright",
  provides: ["smoke", "components"],
  packages: { "playwright-core": "1.66.0" },
  // A computer without a system browser gets the engine's own build of Chromium.
  setup:
    'if ! command -v chromium >/dev/null && ! command -v chromium-browser >/dev/null && ! command -v google-chrome >/dev/null && [ -z "$CHROME_PATH" ]; then node node_modules/playwright-core/cli.js install chromium; fi',
  module: MODULE,
};
