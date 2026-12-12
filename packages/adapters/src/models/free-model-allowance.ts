import type { FreeUsageKind, FreeUsageStanding } from "@rakazo/core";
import {
  evaluateFreeUsage,
  freeUsageBudget,
  freeUsageDay,
  freeUsageLimitError,
  freeUsageMediaRefusal,
} from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { readFreeUsageTally } from "@rakazo/db";
import { UnavailableModelForAuthError } from "./model-selection.js";

/** A call on the deployment's free AI once the person's day is used up; their own keys still run. */
export class FreeModelLimitReachedError extends UnavailableModelForAuthError {
  constructor(message: string) {
    super(message);
    this.name = "FreeModelLimitReachedError";
  }
}

/** Where the person stands against today's free budget, or null when the operator set none. */
export async function freeUsageStanding(
  prisma: PrismaClient,
  userId: string,
  kind: FreeUsageKind = "model",
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<FreeUsageStanding | null> {
  const budget = freeUsageBudget(env);
  if (!budget) return null;
  const { start } = freeUsageDay(now, budget.resetHourUtc);
  const tally = await readFreeUsageTally(prisma, userId, start);
  return evaluateFreeUsage(tally, budget, now, kind);
}

/** Refuses a call on the deployment's model once the person used up today's free budget. */
export async function assertFreeModelAllowance(
  prisma: PrismaClient,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<void> {
  const standing = await freeUsageStanding(prisma, userId, "model", env, now);
  if (standing && !standing.allowed)
    throw new FreeModelLimitReachedError(freeUsageLimitError(standing.resetsAt));
}

/**
 * The tool error for a free image or video that does not fit what is left today, or undefined
 * when it fits or the operator set no budget.
 */
export async function freeMediaRefusal(
  prisma: PrismaClient,
  userId: string,
  kind: "image" | "video",
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<string | undefined> {
  const standing = await freeUsageStanding(prisma, userId, kind, env, now);
  return standing && !standing.allowed
    ? freeUsageMediaRefusal(kind, standing.resetsAt, now)
    : undefined;
}
