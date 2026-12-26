/** The counter `checkRateLimit` reads back, 30 minutes into the window. */
export function rateLimitRow(count: number, windowStartOffsetMs = 1_800_000) {
  return [{ count, lastRequest: BigInt(Date.now() - windowStartOffsetMs) }];
}

/** The rows `fakeRateLimitDb` holds, by key. Clear them between tests. */
export const rateLimitRows = new Map<
  string,
  { count: number; lastRequest: bigint }
>();

/**
 * Stands for the database under `checkRateLimit`: its atomic upsert, played on
 * `rateLimitRows`. Reset past the window, increment within it.
 */
export const fakeRateLimitDb = {
  $queryRaw: async (_sql: TemplateStringsArray, ...values: unknown[]) => {
    const key = values[1] as string;
    const now = values[2] as bigint;
    const windowStart = values[3] as bigint;
    const row = rateLimitRows.get(key);
    const next =
      !row || row.lastRequest < windowStart
        ? { count: 1, lastRequest: now }
        : { count: row.count + 1, lastRequest: row.lastRequest };
    rateLimitRows.set(key, next);
    return [next];
  },
};
