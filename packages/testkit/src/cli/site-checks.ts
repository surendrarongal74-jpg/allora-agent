/**
 * Runs the agent's web project verification on this machine, with the real check engines, so CI
 * proves the pipeline end to end:
 *
 *   tsx packages/testkit/src/cli/site-checks.ts starter [template]  scaffold a template, serve it, verify it
 *   tsx packages/testkit/src/cli/site-checks.ts url <url>  verify an app already being served
 *
 * Exits non-zero unless the verdict is passed. The report is printed as JSON.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ProjectComputer } from "@rakazo/adapters/web-projects";
import {
  rgbaImageCodec,
  scaffoldWebProject,
  siteCheckEngines,
  startWebProjectPreview,
  verificationToolResult,
  verifyWebProject,
} from "@rakazo/adapters/web-projects";
import type { VerificationCheckKind, VerificationThresholds } from "@rakazo/core/web-projects";
import { isWebProjectTemplate } from "@rakazo/core/web-projects";

const run = promisify(execFile);

/** This machine as the bot's computer: the same scripts, run in a local shell. */
const local: ProjectComputer = {
  async run(script, args, timeoutMs) {
    try {
      const { stdout, stderr } = await run("bash", ["-c", script, "site-checks", ...args], {
        timeout: timeoutMs,
        maxBuffer: 64 * 1024 * 1024,
      });
      return { code: 0, stdout, stderr };
    } catch (error) {
      const failed = error as { code?: number; stdout?: string; stderr?: string };
      return {
        code: typeof failed.code === "number" ? failed.code : 1,
        stdout: failed.stdout ?? "",
        stderr: failed.stderr ?? "",
      };
    }
  },
  readFile: async (file) => readFile(file),
  async writeFile(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  },
};

async function main() {
  const [mode, target] = process.argv.slice(2);
  let dir: string;
  let url: string;
  let checks: VerificationCheckKind[];
  let thresholds: VerificationThresholds | undefined;
  if (mode === "starter") {
    dir = path.join(await mkdtemp(path.join(tmpdir(), "site-checks-")), "starter");
    const template = target ?? "starter";
    if (!isWebProjectTemplate(template)) throw new Error(`Unknown template ${template}`);
    await scaffoldWebProject(local, dir, "starter", "Starter app", template);
    url = (await startWebProjectPreview(local, dir)).url;
    checks = ["smoke", "audit", "accessibility", "components"];
  } else if (mode === "url" && target) {
    dir = await mkdtemp(path.join(tmpdir(), "site-checks-"));
    url = target;
    checks = ["smoke", "audit", "accessibility"];
    // The product app needs its server for content, so only what a static build can show is held
    // to the starter's bar: it loads cleanly and is accessible.
    thresholds = { scores: { performance: 0, bestPractices: 0, seo: 0 }, maxConsoleErrors: 50 };
  } else {
    throw new Error("Usage: site-checks.ts starter [template] | url <url>");
  }
  const outcome = await verifyWebProject(
    local,
    siteCheckEngines,
    rgbaImageCodec,
    { dir, url, checks, thresholds },
    new Date(),
  );
  console.log(JSON.stringify(verificationToolResult(outcome, thresholds), null, 2));
  if (mode === "starter") {
    // The dev server was started detached; stop it so the job can end.
    // Wait for it, so the next template's dev server gets the port. The bracket keeps pkill from
    // matching this shell's own command line.
    await run("bash", ["-c", 'pkill -f "[v]ite" || true; sleep 1']);
  }
  process.exitCode = outcome.report.verdict === "passed" ? 0 : 1;
}

await main();
