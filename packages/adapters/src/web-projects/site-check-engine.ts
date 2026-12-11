import type { CheckResult, VerificationCheckKind } from "@rakazo/core/web-projects";
import { checkResultSchema, stableHash, VERIFICATION_CHECK_KINDS } from "@rakazo/core/web-projects";

/**
 * A tool that checks a running web project from inside the bot's computer. Each engine ships an
 * ES module that the shared runner loads there, beside the packages it pins, so nothing here runs
 * a browser on the server and no engine is installed until a verification asks for its checks.
 *
 * The module exports `async function run(ctx)` returning check results, and may export
 * `async function browserPath()` naming a browser it installed, used when the computer has none.
 * `ctx` holds: url, kinds (the requested kinds this engine provides), outDir, chromePath,
 * viewport { width, height }, viewportOnly, interactions, previewUrl.
 */
export interface SiteCheckEngine {
  id: string;
  provides: readonly VerificationCheckKind[];
  /** npm packages the module imports, pinned exactly. */
  packages: Readonly<Record<string, string>>;
  /** Shell run in the toolchain folder after the packages install, for an engine's own setup. */
  setup?: string;
  /** Environment for installing the packages, such as skipping a bundled browser download. */
  installEnv?: Readonly<Record<string, string>>;
  module: string;
}

/** The toolchain lives outside any project, so every project in the computer shares one install. */
export const SITE_CHECK_HOME = "$HOME/.allora/site-check";
export const RUNNER_RESULT_MARKER = "@@ALLORA_SITE_CHECK@@";

/** Engines run one after another; a slow or broken one reports an error for its kinds only. */
export const SITE_CHECK_RUNNER = `import { mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const config = JSON.parse(await readFile(process.argv[2], "utf8"));
await mkdir(config.outDir, { recursive: true });

const SYSTEM_BROWSERS = [
  process.env.CHROME_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

const modules = [];
for (const engine of config.engines) {
  modules.push([engine, await import(new URL("./engines/" + engine.id + ".mjs", import.meta.url))]);
}

let chromePath = SYSTEM_BROWSERS.find((path) => path && existsSync(path));
for (const [engine, module] of modules) {
  if (chromePath) break;
  if (typeof module.browserPath !== "function") continue;
  try {
    chromePath = await module.browserPath();
  } catch (error) {
    process.stderr.write("browser lookup failed for " + engine.id + ": " + error + "\\n");
  }
}

function deadline(ms) {
  const signal = AbortSignal.timeout(ms);
  return new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("timed out after " + Math.round(ms / 1000) + "s"))));
}

const checks = [];
for (const [engine, module] of modules) {
  try {
    const results = await Promise.race([
      module.run({ ...config, kinds: engine.kinds, chromePath }),
      deadline(config.engineTimeoutMs),
    ]);
    checks.push(...results);
  } catch (error) {
    const message = String(error && error.message ? error.message : error).slice(0, 2000);
    for (const kind of engine.kinds) checks.push({ kind, error: engine.id + ": " + message });
  }
}
process.stdout.write("\\n${RUNNER_RESULT_MARKER}" + JSON.stringify({ checks }) + "\\n");
process.exit(0);
`;

/** Which engine answers each requested kind: the first registered engine that provides it. */
export function planEngines(
  engines: readonly SiteCheckEngine[],
  kinds: readonly VerificationCheckKind[],
): { engine: SiteCheckEngine; kinds: VerificationCheckKind[] }[] {
  const plan = new Map<SiteCheckEngine, VerificationCheckKind[]>();
  for (const kind of new Set(kinds)) {
    const engine = engines.find((candidate) => candidate.provides.includes(kind));
    if (!engine) continue;
    plan.set(engine, [...(plan.get(engine) ?? []), kind]);
  }
  return [...plan].map(([engine, planned]) => ({ engine, kinds: planned }));
}

/** A key over every pinned package and setup step, so a changed engine reinstalls once. */
export function toolchainKey(engines: readonly SiteCheckEngine[]): string {
  const text = JSON.stringify(
    [...engines]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((engine) => [engine.id, engine.packages, engine.setup ?? "", engine.installEnv ?? {}]),
  );
  return stableHash(text).toString(16).padStart(8, "0");
}

/**
 * The results the runner printed, read from after its marker so install logs and engine noise
 * before it are ignored. Throws when the runner never got that far. A result that does not match
 * its schema becomes an error for its kind, never a silent pass.
 */
export function parseRunnerOutput(stdout: string): CheckResult[] {
  const at = stdout.lastIndexOf(RUNNER_RESULT_MARKER);
  if (at === -1) throw new Error("The verification runner printed no result.");
  const line = stdout.slice(at + RUNNER_RESULT_MARKER.length).split("\n")[0] ?? "";
  const parsed: unknown = JSON.parse(line);
  const checks =
    parsed && typeof parsed === "object" && Array.isArray((parsed as { checks?: unknown }).checks)
      ? (parsed as { checks: unknown[] }).checks
      : [];
  return checks.flatMap((check): CheckResult[] => {
    const result = checkResultSchema.safeParse(check);
    if (result.success) return [result.data];
    const kind = (check as { kind?: unknown } | null)?.kind;
    return VERIFICATION_CHECK_KINDS.includes(kind as VerificationCheckKind)
      ? [
          {
            kind: kind as VerificationCheckKind,
            error: "The engine returned an unreadable result.",
          },
        ]
      : [];
  });
}
