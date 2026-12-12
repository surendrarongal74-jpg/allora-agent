import type { RgbaImage } from "@rakazo/core/web-projects";
import { expect, it } from "vitest";
import type { ProjectComputer } from "./project-computer.js";
import type { ImageCodec } from "./project-verify.js";
import { previewUrlFor, verificationToolResult, verifyWebProject } from "./project-verify.js";
import type { SiteCheckEngine } from "./site-check-engine.js";
import { RUNNER_RESULT_MARKER } from "./site-check-engine.js";

const browser: SiteCheckEngine = {
  id: "browser",
  provides: ["smoke"],
  packages: { "browser-pkg": "1.0.0" },
  module: "export async function run() {}",
};

function image(width: number, height: number, fill: number): RgbaImage {
  const data = new Uint8Array(width * height * 4).fill(fill);
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  return { width, height, data };
}

/** Files hold a byte naming which image they are; the codec turns it into pixels. */
const codec: ImageCodec = {
  decode: async (bytes, resizeTo) => image(resizeTo?.width ?? 4, resizeTo?.height ?? 2, bytes[0]!),
  encode: async () => new Uint8Array([1]),
};

function fakeComputer(smoke: Record<string, unknown>) {
  const files = new Map<string, Uint8Array>([
    ["site/reference.png", new Uint8Array([255])],
    ["out/page.png", new Uint8Array([0])],
  ]);
  const calls: { args: readonly string[] }[] = [];
  const computer: ProjectComputer = {
    async run(_script, args) {
      calls.push({ args });
      return {
        code: 0,
        stdout: `${RUNNER_RESULT_MARKER}${JSON.stringify({ checks: [smoke] })}\n`,
        stderr: "",
      };
    },
    async readFile(path) {
      const file = files.get(path);
      if (!file) throw new Error(`missing ${path}`);
      return file;
    },
    async writeFile(path, content) {
      files.set(path, content);
    },
  };
  return { computer, files, calls };
}

const smoke = {
  kind: "smoke",
  url: "http://localhost:5173/",
  status: 200,
  loadMs: 10,
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  blank: false,
  screenshot: "out/page.png",
  interactions: [],
};

it("runs the engines in the computer at the reference's size and compares the render with it", async () => {
  const { computer, files, calls } = fakeComputer(smoke);
  const outcome = await verifyWebProject(
    computer,
    [browser],
    codec,
    { dir: "site", url: "http://localhost:5173/", checks: ["visual"], reference: "reference.png" },
    new Date(1_000),
  );
  const config = JSON.parse(calls[0]!.args.at(-1)!);
  expect(config).toMatchObject({
    viewport: { width: 4, height: 2 },
    viewportOnly: true,
    engines: [{ id: "browser", kinds: ["smoke"] }],
  });
  expect(outcome.report.verdict).toBe("failed");
  expect(outcome.report.checks[0]).toMatchObject({ kind: "visual", metrics: { similarity: 0 } });
  expect(files.has("site/.allora/verify/1000/visual-diff.png")).toBe(true);
  expect(
    JSON.parse(new TextDecoder().decode(files.get("site/.allora/verification-log.json"))),
  ).toMatchObject({
    attempts: [{ attempt: 1, verdict: "failed" }],
  });
});

it("tells the next round what it fixed", async () => {
  const { computer } = fakeComputer({ ...smoke, blank: true });
  const request = { dir: "site", url: "http://localhost:5173/", checks: ["smoke" as const] };
  const first = await verifyWebProject(computer, [browser], codec, request, new Date(1));
  expect(verificationToolResult(first)).toMatchObject({
    verdict: "failed",
    next: "fix",
    attempt: 1,
  });
  const fixed = fakeComputer(smoke);
  fixed.files.set(
    "site/.allora/verification-log.json",
    new TextEncoder().encode(
      JSON.stringify({
        attempts: [
          {
            attempt: 1,
            at: "x",
            verdict: "failed",
            failureKeys: ["smoke: The page rendered no visible text or media."],
          },
        ],
      }),
    ),
  );
  const second = await verifyWebProject(fixed.computer, [browser], codec, request, new Date(2));
  expect(verificationToolResult(second)).toMatchObject({
    verdict: "passed",
    next: "done",
    attempt: 2,
    fixed: ["smoke: The page rendered no visible text or media."],
  });
});

it("reports a check no engine provides as missing instead of passing it", async () => {
  const { computer } = fakeComputer(smoke);
  const outcome = await verifyWebProject(
    computer,
    [browser],
    codec,
    { dir: "site", url: "http://localhost:5173/", checks: ["smoke", "audit"] },
    new Date(1),
  );
  expect(outcome.report.verdict).toBe("incomplete");
});

it("reads the page's source in the computer for the design check, without starting an engine", async () => {
  const files = new Map<string, Uint8Array>([
    ["site/src/App.tsx", new TextEncoder().encode("<span>🤖</span>")],
    ["site/src/index.css", new TextEncoder().encode('@import "@fontsource/fraunces";')],
  ]);
  const scripts: string[] = [];
  const computer: ProjectComputer = {
    async run(script) {
      scripts.push(script);
      return { code: 0, stdout: "src/App.tsx\nsrc/index.css\n", stderr: "" };
    },
    async readFile(path) {
      const file = files.get(path);
      if (!file) throw new Error(`missing ${path}`);
      return file;
    },
    async writeFile(path, content) {
      files.set(path, content);
    },
  };
  const outcome = await verifyWebProject(
    computer,
    [browser],
    codec,
    { dir: "site", url: "http://localhost:5173/", checks: ["design"] },
    new Date(1),
  );
  expect(scripts).toHaveLength(1);
  expect(outcome.report.checks[0]).toMatchObject({
    kind: "design",
    status: "failed",
    failures: [expect.stringMatching(/^emoji-icon at src\/App\.tsx:1/)],
  });
});

it("finds the component preview on the page's own server", () => {
  expect(previewUrlFor("http://localhost:5173/app/")).toBe("http://localhost:5173/preview.html");
});
