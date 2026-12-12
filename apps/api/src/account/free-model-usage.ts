import { freeUsageStanding } from "@rakazo/adapters";
import type { FreeModelUsage } from "@rakazo/contracts";
import type { PrismaClient } from "@rakazo/db";

/** What the usage meter shows: the share of today's free budget left and when it resets. */
export async function freeModelUsageStatus(
  prisma: PrismaClient,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  now = new Date(),
): Promise<FreeModelUsage> {
  const standing = await freeUsageStanding(prisma, userId, "model", env, now);
  if (!standing) return { limited: false };
  return {
    limited: true,
    percentLeft: standing.percentLeft,
    low: standing.low,
    exhausted: !standing.allowed,
    credits: { used: standing.usedCredits, limit: standing.limitCredits },
    spent: standing.spent,
    resetsAt: standing.resetsAt.toISOString(),
  };
}
