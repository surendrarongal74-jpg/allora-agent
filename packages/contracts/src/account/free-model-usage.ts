import * as z from "zod";

const credits = z.number().int().nonnegative();

/**
 * A person's use of the deployment's free built-in AI against one shared daily budget: chat and
 * coding tokens, images and videos all spend the same credits.
 */
export const FreeModelUsageSchema = z.discriminatedUnion("limited", [
  /** The operator set no budget, so there is nothing to show. */
  z.object({ limited: z.literal(false) }),
  z.object({
    limited: z.literal(true),
    /** Whole percent of today's budget left, 0 to 100. */
    percentLeft: z.number().int().min(0).max(100),
    /** At or below the operator's warning level, so the chat shows a heads-up. */
    low: z.boolean(),
    /** Nothing left: free runs are refused until the reset. */
    exhausted: z.boolean(),
    credits: z.object({ used: credits, limit: z.number().int().positive() }),
    /** Credits by what spent them today. */
    spent: z.object({ chat: credits, images: credits, videos: credits }),
    /** When everyone's budget starts over. */
    resetsAt: z.string().datetime(),
  }),
]);
export type FreeModelUsage = z.infer<typeof FreeModelUsageSchema>;
