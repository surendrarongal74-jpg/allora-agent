import type { FreeModelUsage } from "@rakazo/contracts";
import { evaluateFreeModelUsage, freeModelLimits } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { readFreeModelUsage } from "@rakazo/db";

/** What the usage meter shows: today's free model use against the operator's limits. */
export async function freeModelUsageStatus(
  prisma: PrismaClient,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<FreeModelUsage> {
  const limits = freeModelLimits(env);
  if (!limits) return { limited: false, requests: { used: 0, limit: 1 } };
  const usage = await readFreeModelUsage(prisma, userId, limits.burstSeconds, now);
  const allowance = evaluateFreeModelUsage(usage, limits, now);
  return {
    limited: true,
    requests: { used: allowance.usedRequests, limit: limits.dailyRequests },
    ...(limits.dailyTokens > 0
      ? { tokens: { used: allowance.usedTokens, limit: limits.dailyTokens } }
      : {}),
    ...(allowance.dailyResetsAt ? { resetsAt: allowance.dailyResetsAt.toISOString() } : {}),
  };
}
