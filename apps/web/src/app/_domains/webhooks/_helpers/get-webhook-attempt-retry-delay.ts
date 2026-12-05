import { WEBHOOK_ATTEMPT_RETRY_DELAYS_MS } from "./webhook-limits";

/**
 * The wait before the next automatic Attempt, given the rank (1 to 8) of the
 * Attempt that just failed. Null after the eighth: the Delivery has failed.
 */
export function getWebhookAttemptRetryDelay(
  failedAttemptRank: number,
): number | null {
  return WEBHOOK_ATTEMPT_RETRY_DELAYS_MS[failedAttemptRank - 1] ?? null;
}
