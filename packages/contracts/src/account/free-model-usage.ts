import * as z from "zod";

/** A person's use of the deployment's free built-in model against its limits. */
export const FreeModelUsageSchema = z.object({
  /** False when the operator has no free model limits, so there is nothing to show. */
  limited: z.boolean(),
  requests: z.object({ used: z.number().int().nonnegative(), limit: z.number().int().positive() }),
  /** Absent when the operator turned the token cap off. */
  tokens: z
    .object({ used: z.number().int().nonnegative(), limit: z.number().int().positive() })
    .optional(),
  /** When the daily window next frees room; absent with no recent use. */
  resetsAt: z.string().datetime().optional(),
});
export type FreeModelUsage = z.infer<typeof FreeModelUsageSchema>;
