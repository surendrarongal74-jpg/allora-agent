import { expect, it } from "vitest";
import type { VerificationReport } from "./verification.js";
import {
  emptyVerificationLog,
  parseVerificationLog,
  recordVerificationAttempt,
} from "./verification-loop.js";

const report = (
  verdict: VerificationReport["verdict"],
  failures: string[] = [],
): VerificationReport => ({
  verdict,
  checks: [
    {
      kind: "smoke",
      status: failures.length ? "failed" : "passed",
      failures,
      metrics: {},
      screenshots: [],
    },
  ],
});
const at = new Date("2026-01-01T00:00:00Z");

it("says what a round fixed and what it introduced compared with the round before", () => {
  const first = recordVerificationAttempt(emptyVerificationLog(), report("failed", ["A", "B"]), at);
  expect(first.step).toMatchObject({ attempt: 1, next: "fix", fixed: [], introduced: [] });
  const second = recordVerificationAttempt(first.log, report("failed", ["B", "C"]), at);
  expect(second.step).toMatchObject({
    attempt: 2,
    fixed: ["smoke: A"],
    introduced: ["smoke: C"],
    remainingAttempts: 3,
  });
});

it("stops after the attempt budget and starts it again after a pass", () => {
  let log = emptyVerificationLog();
  let next = "";
  for (let round = 0; round < 3; round += 1) {
    const result = recordVerificationAttempt(log, report("failed", ["A"]), at, 3);
    log = result.log;
    next = result.step.next;
  }
  expect(next).toBe("stop");
  const passed = recordVerificationAttempt(log, report("passed"), at, 3);
  expect(passed.step).toMatchObject({ next: "done", remainingAttempts: 3, fixed: ["smoke: A"] });
  const regressed = recordVerificationAttempt(passed.log, report("failed", ["A"]), at, 3);
  expect(regressed.step).toMatchObject({ next: "fix", remainingAttempts: 2 });
});

it("asks for the missing checks when the round is incomplete", () => {
  const { step } = recordVerificationAttempt(emptyVerificationLog(), report("incomplete"), at);
  expect(step.next).toBe("complete_checks");
});

it("starts a fresh log from a missing or damaged file", () => {
  expect(parseVerificationLog(undefined)).toEqual(emptyVerificationLog());
  expect(parseVerificationLog("{not json")).toEqual(emptyVerificationLog());
  expect(parseVerificationLog('{"attempts":"no"}')).toEqual(emptyVerificationLog());
});
