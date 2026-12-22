import "server-only";

export type RateLimitCounter = {
  /** `null` where there is no ceiling, so always on a self-hosted instance. */
  limit: number | null;
  used: number;
  /** `null` when nothing opened the current window yet. */
  resetsAt: Date | null;
};

/**
 * Reads one stored counter of the limiter without charging it: what is used
 * of `limit` in the current window, and when the window ends.
 */
export function readRateLimitCounter(
  row: { count: number; lastRequest: bigint } | undefined,
  limit: number,
  windowMs: number,
  now: Date,
): RateLimitCounter {
  const resetsAt = row ? Number(row.lastRequest) + windowMs : null;
  // A window past its end is reset by the next charge, so nothing is used.
  if (!row || resetsAt === null || resetsAt <= now.getTime()) {
    return { limit, used: 0, resetsAt: null };
  }
  // Refused charges keep counting; `used` never reads past the ceiling.
  return {
    limit,
    used: Math.min(row.count, limit),
    resetsAt: new Date(resetsAt),
  };
}
