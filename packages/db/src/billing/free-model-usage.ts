import type { FreeUsageTally } from "@rakazo/core";
import type { PrismaClient } from "../database/client.js";
import { runAsSystem } from "../database/row-security.js";

/** Usage rows a free image or video records; they carry no tokens. */
export const FREE_MEDIA_OPERATION_KINDS = ["image", "video"] as const;

/**
 * A person's use of the deployment's own AI since the day's reset, across every Space they use:
 * model tokens, and images and videos the deployment's hosted provider made. Calls on their own
 * connections are billed to them and not counted.
 */
export async function readFreeUsageTally(
  prisma: PrismaClient,
  userId: string,
  since: Date,
): Promise<FreeUsageTally> {
  const [row] = await runAsSystem(
    "read a person's free usage for its daily budget",
    () =>
      prisma.$queryRaw<{ tokens: bigint; images: bigint; videos: bigint }[]>`
      SELECT
        COALESCE(SUM(COALESCE("totalTokens", 0))
          FILTER (WHERE "operationKind" NOT IN ('image', 'video')), 0)::bigint AS tokens,
        COUNT(*) FILTER (WHERE "operationKind" = 'image')::bigint AS images,
        COUNT(*) FILTER (WHERE "operationKind" = 'video')::bigint AS videos
      FROM usage_records
      WHERE "userId" = ${userId} AND billing = 'deployment' AND "createdAt" >= ${since}`,
  );
  return {
    tokens: Number(row?.tokens ?? 0),
    images: Number(row?.images ?? 0),
    videos: Number(row?.videos ?? 0),
  };
}

/**
 * Records one free image or video against the person's daily budget, once per generation. The row
 * costs nothing in money and counts no tokens; only the free budget reads it.
 */
export async function recordFreeMediaUse(
  prisma: Pick<PrismaClient, "usageRecord">,
  run: { id: string; botId: string; userId: string; spaceId: string },
  use: { kind: "image" | "video"; provider: string; generationId: string },
) {
  await prisma.usageRecord.createMany({
    data: [
      {
        spaceId: run.spaceId,
        userId: run.userId,
        botId: run.botId,
        runId: run.id,
        parentRunId: run.id,
        provider: use.provider,
        model: `${use.provider}-${use.kind}`,
        billing: "deployment",
        fundingSource: "operator",
        operationKind: use.kind,
        callId: `free-media:${use.generationId}`,
      },
    ],
    skipDuplicates: true,
  });
}
