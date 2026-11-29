/**
 * One shared daily budget for the deployment's free built-in AI. Chat and coding tokens, images
 * and videos all spend credits from the same budget, so people see one "% of today's usage left"
 * instead of separate message counts. An operator turns it on with RAKAZO_FREE_USAGE_LIMITS=1 (the
 * earlier RAKAZO_FREE_MODEL_LIMITS=1 still works) and can change every number. A person's own
 * model and media connections are never counted or limited.
 */
export type FreeUsageBudget = {
  /** Credits each person gets per day. */
  dailyCredits: number;
  /** Model tokens (input and output together) that cost one credit. */
  tokensPerCredit: number;
  /** Credits one generated image costs. */
  imageCredits: number;
  /** Credits one generated video costs. */
  videoCredits: number;
  /** Share of the budget left, in percent, at or below which the app warns. */
  warnPercent: number;
  /** Hour of the day, in UTC, when everyone's budget starts over. */
  resetHourUtc: number;
};

export const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_FREE_USAGE_BUDGET: FreeUsageBudget = {
  dailyCredits: 2_000,
  tokensPerCredit: 1_000,
  imageCredits: 20,
  videoCredits: 100,
  warnPercent: 10,
  resetHourUtc: 0,
};

type Env = Readonly<Record<string, string | undefined>>;

function whole(env: Env, name: string, fallback: number, min: number, max?: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || (max !== undefined && value > max)) {
    const range = max === undefined ? `at least ${min}` : `from ${min} to ${max}`;
    throw new Error(`${name} must be a whole number ${range}, received "${raw}"`);
  }
  return value;
}

const ON = ["1", "true", "on", "yes"];

/** The budget the operator set, or null when free usage limits are off. */
export function freeUsageBudget(env: Env): FreeUsageBudget | null {
  const flag = (env.RAKAZO_FREE_USAGE_LIMITS ?? env.RAKAZO_FREE_MODEL_LIMITS)?.trim().toLowerCase();
  if (!ON.includes(flag ?? "")) return null;
  const d = DEFAULT_FREE_USAGE_BUDGET;
  return {
    dailyCredits: whole(env, "RAKAZO_FREE_DAILY_CREDITS", d.dailyCredits, 1),
    tokensPerCredit: whole(env, "RAKAZO_FREE_TOKENS_PER_CREDIT", d.tokensPerCredit, 1),
    imageCredits: whole(env, "RAKAZO_FREE_IMAGE_CREDITS", d.imageCredits, 0),
    videoCredits: whole(env, "RAKAZO_FREE_VIDEO_CREDITS", d.videoCredits, 0),
    warnPercent: whole(env, "RAKAZO_FREE_USAGE_WARN_PERCENT", d.warnPercent, 0, 100),
    resetHourUtc: whole(env, "RAKAZO_FREE_USAGE_RESET_HOUR_UTC", d.resetHourUtc, 0, 23),
  };
}

/** The day the budget is counted over: from the last reset to the next. */
export function freeUsageDay(now: Date, resetHourUtc: number): { start: Date; resetsAt: Date } {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), resetHourUtc),
  );
  if (start.getTime() > now.getTime()) start.setTime(start.getTime() - DAY_MS);
  return { start, resetsAt: new Date(start.getTime() + DAY_MS) };
}

/** One person's free use since the day's reset, read from their usage records. */
export type FreeUsageTally = { tokens: number; images: number; videos: number };

/** What the person is about to spend: a model call, whose cost is known only after, or media. */
export type FreeUsageKind = "model" | "image" | "video";

export type FreeUsageStanding = {
  allowed: boolean;
  usedCredits: number;
  limitCredits: number;
  /** Whole percent of the day's budget left, 0 to 100. */
  percentLeft: number;
  /** True at or below the operator's warning level. */
  low: boolean;
  resetsAt: Date;
  /** Credits by what spent them, so a meter can say where the day went. */
  spent: { chat: number; images: number; videos: number };
};

export function freeUsageCredits(tally: FreeUsageTally, budget: FreeUsageBudget) {
  const chat = Math.ceil(tally.tokens / budget.tokensPerCredit);
  const images = tally.images * budget.imageCredits;
  const videos = tally.videos * budget.videoCredits;
  return { chat, images, videos, total: chat + images + videos };
}

/**
 * Whether the person can spend more today. A model call is allowed while any credit is left, since
 * its size is known only after it runs; an image or video needs its whole price left.
 */
export function evaluateFreeUsage(
  tally: FreeUsageTally,
  budget: FreeUsageBudget,
  now: Date,
  kind: FreeUsageKind = "model",
): FreeUsageStanding {
  const { resetsAt } = freeUsageDay(now, budget.resetHourUtc);
  const credits = freeUsageCredits(tally, budget);
  const left = Math.max(0, budget.dailyCredits - credits.total);
  const percentLeft = Math.floor((left / budget.dailyCredits) * 100);
  const price = kind === "image" ? budget.imageCredits : kind === "video" ? budget.videoCredits : 0;
  return {
    allowed: kind === "model" ? left > 0 : left >= Math.max(price, 1),
    usedCredits: credits.total,
    limitCredits: budget.dailyCredits,
    percentLeft,
    low: percentLeft <= budget.warnPercent,
    resetsAt,
    spent: { chat: credits.chat, images: credits.images, videos: credits.videos },
  };
}

const FREE_USAGE_ERROR =
  /^(?:Free usage limit reached \(resets (\S+)\)|Free model limit reached \((?:daily|burst), resets (\S+)\))\.$/;

/** The run error a used-up budget records. Clients turn it into a short note in local time. */
export function freeUsageLimitError(resetsAt: Date): string {
  return `Free usage limit reached (resets ${resetsAt.toISOString()}).`;
}

/** Reads the run error back; also reads the message older servers recorded. */
export function parseFreeUsageLimitError(details: string): { resetsAt: Date } | undefined {
  const match = FREE_USAGE_ERROR.exec(details.trim());
  if (!match) return undefined;
  const resetsAt = new Date((match[1] ?? match[2])!);
  if (Number.isNaN(resetsAt.getTime())) return undefined;
  return { resetsAt };
}

/** The tool error a bot reads when a free image or video does not fit today's budget. */
export function freeUsageMediaRefusal(kind: "image" | "video", resetsAt: Date, now: Date): string {
  return `Today's free usage does not have enough left for this ${kind}. It resets in ${formatResetsIn(resetsAt, now)}. Tell the user, and offer to continue without it.`;
}

/** "5 h", "1 h 20 min" or "15 min": how long until the budget starts over. */
export function formatResetsIn(resetsAt: Date, now: Date): string {
  const minutes = Math.max(1, Math.ceil((resetsAt.getTime() - now.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest && hours < 3 ? `${hours} h ${rest} min` : `${Math.round(minutes / 60)} h`;
}
