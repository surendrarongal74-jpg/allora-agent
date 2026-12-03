import type { DailyCredits } from "@rakazo/contracts";
import {
  creditsForUsage,
  DAILY_CREDITS_PER_USER,
  dailyCreditWindow,
} from "@rakazo/contracts";
import { ClientError } from "@rakazo/core";
import type { PrismaClient } from "../generated/prisma/client.js";

export const DAILY_CREDITS_EXHAUSTED_CODE = "daily_credits_exhausted";

export class DailyCreditsExhaustedError extends ClientError {
  constructor(credits: DailyCredits) {
    super(
      "TOO_MANY_REQUESTS",
      `You have used today's ${credits.limit.toLocaleString("en-US")} credits. They refill at ${credits.resetsAt}.`,
      DAILY_CREDITS_EXHAUSTED_CODE,
    );
    this.name = "DailyCreditsExhaustedError";
  }
}

/** A deployment may raise or lower the allowance with DAILY_CREDITS; 0 turns the limit off. */
export function dailyCreditLimit(env: Record<string, string | undefined> = process.env): number {
  const raw = env.DAILY_CREDITS?.trim();
  if (!raw) return DAILY_CREDITS_PER_USER;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DAILY_CREDITS_PER_USER;
}

/** Today's credits for one user, read from the usage they recorded since midnight UTC. */
export async function readDailyCredits(
  prisma: Pick<PrismaClient, "usageRecord">,
  userId: string,
  now = new Date(),
  limit = dailyCreditLimit(),
): Promise<DailyCredits> {
  const { start, resetsAt } = dailyCreditWindow(now);
  const where = { userId, createdAt: { gte: start } };
  const [tokens, media] = await Promise.all([
    prisma.usageRecord.aggregate({
      where: { ...where, operationKind: { notIn: ["image", "video"] } },
      _sum: {
        totalTokens: true,
        inputTokens: true,
        outputTokens: true,
        cacheReadTokens: true,
        cacheWriteTokens: true,
      },
    }),
    prisma.usageRecord.count({ where: { ...where, operationKind: { in: ["image", "video"] } } }),
  ]);
  const sum = tokens._sum;
  const counted =
    sum.totalTokens ??
    (sum.inputTokens ?? 0) +
      (sum.outputTokens ?? 0) +
      (sum.cacheReadTokens ?? 0) +
      (sum.cacheWriteTokens ?? 0);
  const used = creditsForUsage(counted, media);
  return {
    limit,
    used,
    remaining: Math.max(0, limit - used),
    resetsAt: resetsAt.toISOString(),
  };
}

/** Refuses new work once a user has spent today's credits. A limit of 0 means unlimited. */
export async function assertDailyCredits(
  prisma: Pick<PrismaClient, "usageRecord">,
  userId: string,
  now = new Date(),
): Promise<void> {
  const limit = dailyCreditLimit();
  if (limit === 0) return;
  const credits = await readDailyCredits(prisma, userId, now, limit);
  if (credits.remaining <= 0) throw new DailyCreditsExhaustedError(credits);
}
