import * as z from "zod";

/** Credits every user gets each day. The allowance refills at midnight UTC. */
export const DAILY_CREDITS_PER_USER = 10_000;
/** Model tokens (input, output, cache and reasoning together) one credit pays for. */
export const TOKENS_PER_CREDIT = 1_000;
/** An image or video counts as this many credits. */
export const MEDIA_CREDITS = 50;

export const DailyCreditsSchema = z.object({
  limit: z.number().int().nonnegative(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  /** ISO time of the next refill. */
  resetsAt: z.string(),
});
export type DailyCredits = z.infer<typeof DailyCreditsSchema>;

/** Start of the current credit day (midnight UTC) and the next refill. */
export function dailyCreditWindow(now: Date): { start: Date; resetsAt: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, resetsAt: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/** Credits a day's usage spent: tokens rounded up to whole credits, plus media. */
export function creditsForUsage(tokens: number, mediaItems: number): number {
  return Math.ceil(Math.max(0, tokens) / TOKENS_PER_CREDIT) + Math.max(0, mediaItems) * MEDIA_CREDITS;
}
