/**
 * Per-person limits on the deployment's free built-in model. An operator turns them on with
 * RAKAZO_FREE_MODEL_LIMITS=1 and can change each number; a person's own model connections are
 * never counted or limited.
 */
export type FreeModelLimits = {
  /** Model calls allowed in any rolling 24 hours. */
  dailyRequests: number;
  /** Tokens allowed in any rolling 24 hours; 0 turns the token cap off. */
  dailyTokens: number;
  /** Model calls allowed within `burstSeconds`. */
  burstRequests: number;
  burstSeconds: number;
};

export const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_FREE_MODEL_LIMITS: FreeModelLimits = {
  dailyRequests: 200,
  dailyTokens: 2_000_000,
  burstRequests: 20,
  burstSeconds: 60,
};

type Env = Readonly<Record<string, string | undefined>>;

function count(env: Env, name: string, fallback: number, min: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min) {
    throw new Error(`${name} must be a whole number of at least ${min}, received "${raw}"`);
  }
  return value;
}

/** The limits the operator set, or null when free model limits are off. */
export function freeModelLimits(env: Env): FreeModelLimits | null {
  if (!["1", "true", "on"].includes(env.RAKAZO_FREE_MODEL_LIMITS?.trim().toLowerCase() ?? ""))
    return null;
  const d = DEFAULT_FREE_MODEL_LIMITS;
  return {
    dailyRequests: count(env, "RAKAZO_FREE_MODEL_DAILY_REQUESTS", d.dailyRequests, 1),
    dailyTokens: count(env, "RAKAZO_FREE_MODEL_DAILY_TOKENS", d.dailyTokens, 0),
    burstRequests: count(env, "RAKAZO_FREE_MODEL_BURST_REQUESTS", d.burstRequests, 1),
    burstSeconds: count(env, "RAKAZO_FREE_MODEL_BURST_SECONDS", d.burstSeconds, 1),
  };
}

/** One person's free model calls in the two windows, read from their usage records. */
export type FreeModelUsageWindow = {
  dailyRequests: number;
  dailyTokens: number;
  /** When the oldest call still inside the 24 hours was made. */
  oldestDailyAt: Date | null;
  burstRequests: number;
  oldestBurstAt: Date | null;
};

export type FreeModelLimitKind = "daily" | "burst";

export type FreeModelAllowance = {
  allowed: boolean;
  /** Which limit stopped the call; the daily one wins when both are reached. */
  reached?: FreeModelLimitKind;
  /** When the call that frees the reached limit leaves its window. */
  resetsAt?: Date;
  usedRequests: number;
  usedTokens: number;
  /** When the daily window next frees room, so the meter can say when it resets. */
  dailyResetsAt: Date | null;
};

export function evaluateFreeModelUsage(
  usage: FreeModelUsageWindow,
  limits: FreeModelLimits,
  now: Date,
): FreeModelAllowance {
  const dailyResetsAt = usage.oldestDailyAt
    ? new Date(usage.oldestDailyAt.getTime() + DAY_MS)
    : null;
  const base = {
    usedRequests: usage.dailyRequests,
    usedTokens: usage.dailyTokens,
    dailyResetsAt,
  };
  const dailyReached =
    usage.dailyRequests >= limits.dailyRequests ||
    (limits.dailyTokens > 0 && usage.dailyTokens >= limits.dailyTokens);
  if (dailyReached) {
    return {
      ...base,
      allowed: false,
      reached: "daily",
      resetsAt: dailyResetsAt ?? new Date(now.getTime() + DAY_MS),
    };
  }
  if (usage.burstRequests >= limits.burstRequests) {
    const windowMs = limits.burstSeconds * 1000;
    return {
      ...base,
      allowed: false,
      reached: "burst",
      resetsAt: new Date((usage.oldestBurstAt ?? now).getTime() + windowMs),
    };
  }
  return { ...base, allowed: true };
}

const FREE_MODEL_LIMIT_ERROR = /^Free model limit reached \((daily|burst), resets (\S+)\)\.$/;

/** The run error a reached limit records. Clients turn it into a short note in local time. */
export function freeModelLimitError(kind: FreeModelLimitKind, resetsAt: Date): string {
  return `Free model limit reached (${kind}, resets ${resetsAt.toISOString()}).`;
}

export function parseFreeModelLimitError(
  details: string,
): { kind: FreeModelLimitKind; resetsAt: Date } | undefined {
  const match = FREE_MODEL_LIMIT_ERROR.exec(details.trim());
  if (!match) return undefined;
  const resetsAt = new Date(match[2]!);
  if (Number.isNaN(resetsAt.getTime())) return undefined;
  return { kind: match[1] as FreeModelLimitKind, resetsAt };
}
