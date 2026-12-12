import type {
  CheckResult,
  RgbaImage,
  VerificationCheckKind,
  VerificationReport,
  VerificationStep,
  VerificationThresholds,
} from "@rakazo/core/web-projects";
import {
  aggregateVerification,
  compareImages,
  lintDesign,
  parseVerificationLog,
  recordVerificationAttempt,
  resolveThresholds,
  WEB_PROJECT_PREVIEW_PATH,
  WEB_PROJECT_STORIES_GLOBAL,
} from "@rakazo/core/web-projects";
import { bestEffort } from "@rakazo/logging";
import type { ProjectComputer } from "./project-computer.js";
import { outputTail } from "./project-computer.js";
import type { SiteCheckEngine } from "./site-check-engine.js";
import {
  parseRunnerOutput,
  planEngines,
  SITE_CHECK_HOME,
  SITE_CHECK_RUNNER,
  toolchainKey,
} from "./site-check-engine.js";

export type Interaction = {
  action: "click" | "fill" | "press" | "goto" | "expect_visible" | "expect_text";
  selector?: string;
  value?: string;
  text?: string;
  key?: string;
  url?: string;
  label?: string;
};

export type VerifyRequest = {
  /** The project folder, resolved to the bot's workspace; its `.allora` folder keeps results. */
  dir: string;
  url: string;
  checks: VerificationCheckKind[];
  thresholds?: VerificationThresholds;
  interactions?: Interaction[];
  /** The component preview page; defaults to the starter's preview on the same server. */
  previewUrl?: string;
  /** A screenshot or design the page should look like, as a file in the project. */
  reference?: string;
  maxAttempts?: number;
};

export type VerifyOutcome = { report: VerificationReport; step: VerificationStep; outDir: string };

export type ImageCodec = {
  decode(bytes: Uint8Array, resizeTo?: { width: number; height: number }): Promise<RgbaImage>;
  encode(image: RgbaImage): Promise<Uint8Array>;
};

const INSTALL_TIMEOUT_MS = 10 * 60_000;
const RUN_TIMEOUT_MS = 8 * 60_000;
const ENGINE_TIMEOUT_MS = 3 * 60_000;
const IMAGE_MAX_BYTES = 20_000_000;
const DEFAULT_VIEWPORT = { width: 1280, height: 800 };

/** Installs each engine's pinned packages once per toolchain key, then runs the runner. */
const RUN_SCRIPT = `set -u
command -v node >/dev/null || { echo "Node.js 20 or newer is needed in this computer to verify web projects. Install it, then verify again." >&2; exit 3; }
home="${SITE_CHECK_HOME}"
mkdir -p "$home/engines" "$1"
if [ "$(cat "$home/.toolchain" 2>/dev/null)" != "$2" ]; then
  (
    set -e
    cd "$home"
    [ -f package.json ] || printf '{"private":true,"type":"module"}\\n' > package.json
    eval "$3"
  ) >"$home/install.log" 2>&1 || { tail -c 3000 "$home/install.log" >&2; exit 4; }
  printf '%s' "$2" > "$home/.toolchain"
fi
printf '%s' "$4" > "$home/runner.mjs"
node -e 'const fs=require("fs");const files=JSON.parse(process.argv[1]);for(const[id,source]of Object.entries(files))fs.writeFileSync(process.argv[2]+"/engines/"+id+".mjs",source);' "$5" "$home"
printf '%s' "$6" > "$1/config.json"
node "$home/runner.mjs" "$1/config.json"
`;

function installCommands(engines: readonly SiteCheckEngine[]): string {
  return engines
    .map((engine) => {
      const env = Object.entries(engine.installEnv ?? {})
        .map(([key, value]) => `${key}=${shellWord(value)}`)
        .join(" ");
      const specs = Object.entries(engine.packages)
        .map(([name, version]) => shellWord(`${name}@${version}`))
        .join(" ");
      const install = `${env ? `env ${env} ` : ""}npm install --no-audit --no-fund --save-exact ${specs}`;
      return engine.setup ? `${install}\n${engine.setup}` : install;
    })
    .join("\n");
}

function shellWord(value: string): string {
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

const DESIGN_FILES_MAX = 400;
const DESIGN_FILE_MAX_BYTES = 200_000;

/** The page's own source, leaving out dependencies, stories, tests and generated output. */
const LIST_DESIGN_FILES = `cd "$1" || exit 0
find index.html src -type f \\( -name '*.tsx' -o -name '*.jsx' -o -name '*.css' -o -name '*.html' \\) \\
  -not -path '*/node_modules/*' -not -name '*.stories.*' -not -name '*.test.*' 2>/dev/null | head -n ${DESIGN_FILES_MAX}
`;

async function designCheck(computer: ProjectComputer, dir: string): Promise<CheckResult> {
  const listed = await computer.run(LIST_DESIGN_FILES, [dir], 60_000);
  const paths = listed.stdout.split("\n").filter(Boolean);
  const decoder = new TextDecoder();
  const files = await Promise.all(
    paths.map(async (path) => ({
      path,
      content: decoder.decode(await computer.readFile(`${dir}/${path}`, DESIGN_FILE_MAX_BYTES)),
    })),
  );
  if (files.length === 0) {
    return { kind: "design", error: "No page source was found under src or index.html." };
  }
  return { kind: "design", files: files.length, issues: lintDesign(files).slice(0, 500) };
}

/** The URL of the component preview, on the same server as the page unless given. */
export function previewUrlFor(url: string, previewUrl?: string): string {
  return previewUrl ?? new URL(WEB_PROJECT_PREVIEW_PATH, url).href;
}

async function visualCheck(
  computer: ProjectComputer,
  codec: ImageCodec,
  request: VerifyRequest,
  smoke: CheckResult | undefined,
  outDir: string,
  referencePath: string,
): Promise<CheckResult> {
  if (!smoke || "error" in smoke || smoke.kind !== "smoke" || !smoke.screenshot) {
    return {
      kind: "visual",
      error: "The page could not be screenshotted, so it was not compared.",
    };
  }
  const reference = await codec.decode(await computer.readFile(referencePath, IMAGE_MAX_BYTES));
  const render = await codec.decode(await computer.readFile(smoke.screenshot, IMAGE_MAX_BYTES), {
    width: reference.width,
    height: reference.height,
  });
  const diff = compareImages(reference, render);
  const diffImage = `${outDir}/visual-diff.png`;
  await computer.writeFile(diffImage, await codec.encode(diff.diff));
  return {
    kind: "visual",
    reference: request.reference!,
    screenshot: smoke.screenshot,
    similarity: diff.similarity,
    regions: diff.regions,
    diffImage,
  };
}

/**
 * Run the requested checks against the running project from inside the bot's computer, compare
 * the render with a reference when one is given, and record the round in the project's log so the
 * next round can say what was fixed and what regressed.
 */
export async function verifyWebProject(
  computer: ProjectComputer,
  engines: readonly SiteCheckEngine[],
  codec: ImageCodec,
  request: VerifyRequest,
  now: Date,
): Promise<VerifyOutcome> {
  const checks = [...new Set(request.checks)];
  const visual = checks.includes("visual") && request.reference !== undefined;
  const engineKinds: VerificationCheckKind[] = checks.filter(
    (kind) => kind !== "visual" && kind !== "design",
  );
  if (visual && !engineKinds.includes("smoke")) engineKinds.push("smoke");
  const plan = planEngines(engines, engineKinds);
  const outDir = `${request.dir}/.allora/verify/${now.getTime()}`;
  let viewport = DEFAULT_VIEWPORT;
  const referencePath = request.reference ? `${request.dir}/${request.reference}` : undefined;
  if (visual && referencePath) {
    const reference = await codec.decode(await computer.readFile(referencePath, IMAGE_MAX_BYTES));
    viewport = { width: reference.width, height: reference.height };
  }
  const config = {
    url: request.url,
    outDir,
    viewport,
    viewportOnly: visual,
    interactions: request.interactions ?? [],
    previewUrl: previewUrlFor(request.url, request.previewUrl),
    storiesGlobal: WEB_PROJECT_STORIES_GLOBAL,
    engineTimeoutMs: ENGINE_TIMEOUT_MS,
    engines: plan.map(({ engine, kinds }) => ({ id: engine.id, kinds })),
  };
  const used = plan.map(({ engine }) => engine);
  const moduleFiles = Object.fromEntries(used.map((engine) => [engine.id, engine.module]));
  let results: CheckResult[] = [];
  if (plan.length > 0) {
    const run = await computer.run(
      RUN_SCRIPT,
      [
        outDir,
        toolchainKey(used),
        installCommands(used),
        SITE_CHECK_RUNNER,
        JSON.stringify(moduleFiles),
        JSON.stringify(config),
      ],
      INSTALL_TIMEOUT_MS + RUN_TIMEOUT_MS,
    );
    if (run.code !== 0) throw new Error(outputTail(run) || "The verification runner failed.");
    results = parseRunnerOutput(run.stdout);
  }
  if (visual && referencePath) {
    const smoke = results.find((result) => result.kind === "smoke");
    results.push(
      await visualCheck(computer, codec, request, smoke, outDir, referencePath).catch(
        (error: unknown): CheckResult => ({
          kind: "visual",
          error: error instanceof Error ? error.message : String(error),
        }),
      ),
    );
  } else if (checks.includes("visual")) {
    results.push({ kind: "visual", error: "A visual check needs a reference image." });
  }
  if (checks.includes("design")) {
    results.push(
      await designCheck(computer, request.dir).catch(
        (error: unknown): CheckResult => ({
          kind: "design",
          error: error instanceof Error ? error.message : String(error),
        }),
      ),
    );
  }
  const report = aggregateVerification(checks, results, request.thresholds);
  const logPath = `${request.dir}/.allora/verification-log.json`;
  // The first attempt has no log yet.
  const previous = await bestEffort(
    "read the verification log",
    computer.readFile(logPath, 1_000_000).then((bytes) => new TextDecoder().decode(bytes)),
  );
  const { log, step } = recordVerificationAttempt(
    parseVerificationLog(previous),
    report,
    now,
    request.maxAttempts,
  );
  await computer.writeFile(logPath, new TextEncoder().encode(`${JSON.stringify(log, null, 2)}\n`));
  return { report, step, outDir };
}

/** What the model reads back: the verdict, what to do next, and the failures to fix first. */
export function verificationToolResult(
  outcome: VerifyOutcome,
  thresholds?: VerificationThresholds,
) {
  const { report, step } = outcome;
  return {
    verdict: report.verdict,
    next: step.next,
    attempt: step.attempt,
    remainingAttempts: step.remainingAttempts,
    ...(step.fixed.length ? { fixed: step.fixed.slice(0, 10) } : {}),
    ...(step.introduced.length ? { introduced: step.introduced.slice(0, 10) } : {}),
    thresholds: resolveThresholds(thresholds),
    checks: report.checks.map((check) => ({
      kind: check.kind,
      status: check.status,
      metrics: check.metrics,
      ...(check.failures.length ? { failures: check.failures.slice(0, 15) } : {}),
      ...(check.screenshots.length ? { screenshots: check.screenshots.slice(0, 10) } : {}),
    })),
    results: outcome.outDir,
  };
}
