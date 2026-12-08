import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("classifies frontend QA findings offline", { timeout: 70_000 }, () => {
  const tests = fileURLToPath(new URL("../../computer/test_frontend_qa.py", import.meta.url));
  expect(() => execFileSync("python3", [tests], { timeout: 60_000, stdio: "pipe" })).not.toThrow();
});
