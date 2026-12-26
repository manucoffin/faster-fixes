/** The counter `checkRateLimit` reads back, 30 minutes into the window. */
export function rateLimitRow(count: number, windowStartOffsetMs = 1_800_000) {
  return [{ count, lastRequest: BigInt(Date.now() - windowStartOffsetMs) }];
}
