import type { VerificationAttempt, VerificationLog } from "@rakazo/contracts/web-projects";
import { verificationLogSchema } from "@rakazo/contracts/web-projects";
import type { VerificationReport, VerificationVerdict } from "./verification.js";
import { verificationFailureKeys } from "./verification.js";

/** Verification rounds after the last pass before the agent must stop and report. */
export const DEFAULT_MAX_VERIFICATION_ATTEMPTS = 5;
const LOG_ENTRIES_KEPT = 50;

export type VerificationNext = "done" | "fix" | "complete_checks" | "stop";

export type VerificationStep = {
  attempt: number;
  verdict: VerificationVerdict;
  /** Failures from the previous round that no longer appear. */
  fixed: string[];
  /** Failures that were not there in the previous round: a regression or a newly reached check. */
  introduced: string[];
  remainingAttempts: number;
  next: VerificationNext;
};

export function emptyVerificationLog(): VerificationLog {
  return { attempts: [] };
}

/** Rounds since the most recent pass; a pass starts the budget again. */
function attemptsSinceLastPass(log: VerificationLog): VerificationAttempt[] {
  const lastPass = log.attempts.findLastIndex((entry) => entry.verdict === "passed");
  return log.attempts.slice(lastPass + 1);
}

/**
 * Observe one verification round: compare it with the round before, append it to the log, and
 * say what the agent does next. Plan, act, observe, repeat, with a fixed budget so a project that
 * cannot pass ends in an honest report instead of an endless loop.
 */
export function recordVerificationAttempt(
  log: VerificationLog,
  report: VerificationReport,
  at: Date,
  maxAttempts = DEFAULT_MAX_VERIFICATION_ATTEMPTS,
): { log: VerificationLog; step: VerificationStep } {
  const previous = log.attempts.at(-1);
  const failureKeys = verificationFailureKeys(report);
  const before = new Set(previous?.failureKeys ?? []);
  const now = new Set(failureKeys);
  const entry: VerificationAttempt = {
    attempt: (previous?.attempt ?? 0) + 1,
    at: at.toISOString(),
    verdict: report.verdict,
    failureKeys,
  };
  const attempts = [...log.attempts, entry].slice(-LOG_ENTRIES_KEPT);
  const used = report.verdict === "passed" ? 0 : attemptsSinceLastPass({ attempts }).length;
  const remainingAttempts = Math.max(0, maxAttempts - used);
  const next: VerificationNext =
    report.verdict === "passed"
      ? "done"
      : remainingAttempts === 0
        ? "stop"
        : report.verdict === "incomplete"
          ? "complete_checks"
          : "fix";
  return {
    log: { attempts },
    step: {
      attempt: entry.attempt,
      verdict: report.verdict,
      fixed: [...before].filter((key) => !now.has(key)),
      introduced: previous ? failureKeys.filter((key) => !before.has(key)) : [],
      remainingAttempts,
      next,
    },
  };
}

/** A log read from the project, or a fresh one when it is missing or unreadable. */
export function parseVerificationLog(raw: string | undefined): VerificationLog {
  if (!raw) return emptyVerificationLog();
  try {
    const parsed = verificationLogSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyVerificationLog();
  } catch (error) {
    if (error instanceof SyntaxError) return emptyVerificationLog();
    throw error;
  }
}
