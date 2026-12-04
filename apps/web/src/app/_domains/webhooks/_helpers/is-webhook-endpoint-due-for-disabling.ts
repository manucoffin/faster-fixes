import { WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS } from "./webhook-limits";

/**
 * The health rule: an endpoint whose Attempts have all failed for 5 days or
 * more, counted from the start of its failure streak, becomes Disabled. False
 * with no streak.
 */
export function isWebhookEndpointDueForDisabling(
  failingSince: Date | null,
  now: Date,
): boolean {
  if (failingSince === null) return false;
  return (
    now.getTime() - failingSince.getTime() >= WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS
  );
}
