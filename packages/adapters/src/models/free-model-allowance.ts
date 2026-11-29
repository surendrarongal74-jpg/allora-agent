import { evaluateFreeModelUsage, freeModelLimitError, freeModelLimits } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { readFreeModelUsage } from "@rakazo/db";
import { UnavailableModelForAuthError } from "./model-selection.js";

/** A call on the deployment's free model past the person's limit; their own keys still run. */
export class FreeModelLimitReachedError extends UnavailableModelForAuthError {
  constructor(message: string) {
    super(message);
    this.name = "FreeModelLimitReachedError";
  }
}

/** Refuses a call on the deployment's model once the person reached a free model limit. */
export async function assertFreeModelAllowance(
  prisma: PrismaClient,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<void> {
  const limits = freeModelLimits(env);
  if (!limits) return;
  const usage = await readFreeModelUsage(prisma, userId, limits.burstSeconds, now);
  const allowance = evaluateFreeModelUsage(usage, limits, now);
  if (!allowance.allowed && allowance.reached && allowance.resetsAt) {
    throw new FreeModelLimitReachedError(
      freeModelLimitError(allowance.reached, allowance.resetsAt),
    );
  }
}
