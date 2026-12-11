import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  diffCheckpoint,
  listCheckpoints,
  parseCheckpointLog,
  restoreCheckpoint,
  saveCheckpoint,
} from "./project-checkpoints.js";
import type { ProjectComputer } from "./project-computer.js";

const run = promisify(execFile);
let dir: string;

/** The checkpoint scripts run in a real shell with real git, as they do in a bot's computer. */
const local: ProjectComputer = {
  async run(script, args) {
    try {
      const { stdout, stderr } = await run("bash", ["-c", script, "test", ...args]);
      return { code: 0, stdout, stderr };
    } catch (error) {
      const failed = error as { code?: number; stdout?: string; stderr?: string };
      return { code: failed.code ?? 1, stdout: failed.stdout ?? "", stderr: failed.stderr ?? "" };
    }
  },
  readFile: async (file) => readFile(file),
  writeFile: (file, content) => writeFile(file, content),
};

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "checkpoints-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

it("restores an earlier version, removes files added since, and can undo the restore", async () => {
  await writeFile(path.join(dir, "App.tsx"), "first");
  const first = await saveCheckpoint(local, dir, "First");
  await writeFile(path.join(dir, "App.tsx"), "second");
  await writeFile(path.join(dir, "New.tsx"), "added");
  const second = await saveCheckpoint(local, dir, "Second");

  expect(await diffCheckpoint(local, dir, first)).toContain("New.tsx");
  await restoreCheckpoint(local, dir, first);
  expect(await readFile(path.join(dir, "App.tsx"), "utf8")).toBe("first");
  await expect(readFile(path.join(dir, "New.tsx"))).rejects.toThrow();

  const history = await listCheckpoints(local, dir);
  expect(history.map((entry) => entry.message)).toEqual([`Restore ${first}`, "Second", "First"]);
  await restoreCheckpoint(local, dir, second);
  expect(await readFile(path.join(dir, "New.tsx"), "utf8")).toBe("added");
});

it("does not add a checkpoint when nothing changed and keeps dependencies out of history", async () => {
  await run("mkdir", ["-p", path.join(dir, "node_modules/pkg")]);
  await writeFile(path.join(dir, "node_modules/pkg/index.js"), "x");
  await writeFile(path.join(dir, "index.html"), "<p>hi</p>");
  const first = await saveCheckpoint(local, dir, "First");
  expect(await saveCheckpoint(local, dir, "Again")).toBe(first);
  expect(await diffCheckpoint(local, dir, first)).not.toContain("node_modules");
});

it("refuses a checkpoint id that is not one", async () => {
  await expect(restoreCheckpoint(local, dir, "HEAD; rm -rf /")).rejects.toThrow(/hex id/);
});

it("parses history lines and skips anything else", () => {
  expect(parseCheckpointLog("abc1234def56\t1700000000\tEdit\tsrc/App.tsx\nwarning: x\n")).toEqual([
    { id: "abc1234def56", at: "2023-11-14T22:13:20.000Z", message: "Edit\tsrc/App.tsx" },
  ]);
});
