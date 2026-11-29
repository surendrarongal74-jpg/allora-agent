import type { FreeModelUsageWindow } from "@rakazo/core";
import { DAY_MS } from "@rakazo/core";
import type { PrismaClient } from "../database/client.js";
import { runAsSystem } from "../database/row-security.js";

/**
 * A person's calls to the deployment's own model over the last 24 hours and the burst window,
 * across every Space they use. Calls on their own connections are billed to them and not counted.
 */
export async function readFreeModelUsage(
  prisma: PrismaClient,
  userId: string,
  burstSeconds: number,
  now: Date,
): Promise<FreeModelUsageWindow> {
  const dayStart = new Date(now.getTime() - DAY_MS);
  const burstStart = new Date(now.getTime() - burstSeconds * 1000);
  const [row] = await runAsSystem(
    "read a person's free model usage for its limits",
    () =>
      prisma.$queryRaw<
        {
          daily: bigint;
          tokens: bigint;
          oldest: Date | null;
          burst: bigint;
          oldestBurst: Date | null;
        }[]
      >`
      SELECT COUNT(*)::bigint AS daily,
        COALESCE(SUM(COALESCE("totalTokens", 0)), 0)::bigint AS tokens,
        MIN("createdAt") AS oldest,
        COUNT(*) FILTER (WHERE "createdAt" > ${burstStart})::bigint AS burst,
        MIN("createdAt") FILTER (WHERE "createdAt" > ${burstStart}) AS "oldestBurst"
      FROM usage_records
      WHERE "userId" = ${userId} AND billing = 'deployment' AND "createdAt" > ${dayStart}`,
  );
  return {
    dailyRequests: Number(row?.daily ?? 0),
    dailyTokens: Number(row?.tokens ?? 0),
    oldestDailyAt: row?.oldest ?? null,
    burstRequests: Number(row?.burst ?? 0),
    oldestBurstAt: row?.oldestBurst ?? null,
  };
}
