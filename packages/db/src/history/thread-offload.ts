import { ACTIVE_RUN_STATUSES, ClientError } from "@rakazo/core";
import type { Prisma, PrismaClient } from "../database/client.js";
import {
  THREAD_LOCK_TRANSACTION_OPTIONS,
  withTransactionRetry,
} from "../database/transaction-retry.js";
import { conversationRunsWhere } from "../runs/cancel-runs.js";

export const THREAD_BUSY_CODE = "THREAD_BUSY";

/** True while a run in this chat, its helpers' included, is working, queued or waiting. */
export async function threadHasActiveWork(
  db: Pick<Prisma.TransactionClient, "run" | "steeringMessage">,
  threadId: string,
): Promise<boolean> {
  const [active, waiting] = await Promise.all([
    db.run.findFirst({
      where: {
        AND: [conversationRunsWhere(threadId), { status: { in: [...ACTIVE_RUN_STATUSES] } }],
      },
      select: { id: true },
    }),
    db.steeringMessage.findFirst({
      where: { claimedAt: null, message: { threadId } },
      select: { messageId: true },
    }),
  ]);
  return Boolean(active || waiting);
}

/**
 * Deletes an idle chat's messages through `throughSeq`, and the events that repeat their content,
 * once the user's phone holds them. Messages after it stay. The compaction cursor moves past the
 * deleted ones and the summary written from them goes, as when retention prunes a chat; the
 * next run reads the context the phone sends back through `restoreThreadContext`.
 */
export async function offloadThreadMessages(
  prisma: Pick<PrismaClient, "$transaction">,
  threadId: string,
  throughSeq: number,
): Promise<number> {
  return withTransactionRetry(() =>
    prisma.$transaction(async (tx) => {
      // The lock every message writer takes: a send waits for this commit.
      const [thread] = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM threads WHERE id = ${threadId} FOR NO KEY UPDATE`;
      if (!thread) return 0;
      if (await threadHasActiveWork(tx, threadId)) {
        throw new ClientError("CONFLICT", "This chat is still working.", THREAD_BUSY_CODE);
      }
      const due = await tx.message.findMany({
        where: { threadId, seq: { lte: throughSeq } },
        select: { id: true, seq: true, clientNonce: true },
      });
      if (due.length === 0) return 0;
      // A signed delivery stays valid after its message goes, so its nonce must still stop a replay.
      await tx.prunedMessageNonce.createMany({
        data: due.flatMap(({ id, seq, clientNonce }) =>
          clientNonce ? [{ threadId, clientNonce, messageId: id, seq }] : [],
        ),
        skipDuplicates: true,
      });
      await tx.message.deleteMany({ where: { threadId, seq: { lte: throughSeq } } });
      const oldestKept = (
        await tx.message.aggregate({ where: { threadId }, _min: { createdAt: true } })
      )._min.createdAt;
      await tx.event.deleteMany({
        where: { threadId, ...(oldestKept ? { createdAt: { lt: oldestKept } } : {}) },
      });
      await tx.thread.update({
        where: { id: threadId },
        data: {
          historyCompactedUpToSeq: Math.max(...due.map((row) => row.seq)),
          historyCompactionSummary: null,
          historyCompactionGeneration: { increment: 1 },
        },
      });
      return due.length;
    }, THREAD_LOCK_TRANSACTION_OPTIONS),
  );
}

/**
 * Stores the conversation the phone sent back as the chat's compacted context, so the next run
 * reads it in place of the deleted messages. Only a chat whose history was offloaded takes it.
 */
export async function restoreThreadContext(
  prisma: Pick<PrismaClient, "$transaction">,
  threadId: string,
  summary: string,
): Promise<boolean> {
  return withTransactionRetry(() =>
    prisma.$transaction(async (tx) => {
      const [thread] = await tx.$queryRaw<
        Array<{ historyCompactedUpToSeq: number | null; nextMessageSeq: number }>
      >`
        SELECT "historyCompactedUpToSeq", "nextMessageSeq" FROM threads
        WHERE id = ${threadId} FOR NO KEY UPDATE`;
      if (thread?.historyCompactedUpToSeq == null) return false;
      // Context is only missing when nothing at or before the cursor is left on the server.
      const kept = await tx.message.findFirst({
        where: { threadId, seq: { lte: thread.historyCompactedUpToSeq } },
        select: { id: true },
      });
      if (kept) return false;
      await tx.thread.update({
        where: { id: threadId },
        data: { historyCompactionSummary: summary },
      });
      return true;
    }, THREAD_LOCK_TRANSACTION_OPTIONS),
  );
}
