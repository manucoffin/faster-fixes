import type { WebhookEndpointHealth } from "../_types/webhook-endpoint-health";
import { isWebhookEndpointDueForDisabling } from "./is-webhook-endpoint-due-for-disabling";
import { WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS } from "./webhook-limits";

/**
 * Disabled wins over a failure streak; a streak on an endpoint that is not
 * Disabled is Failing; anything else is Active.
 */
export function getWebhookEndpointHealth(
  {
    disabledAt,
    failingSince,
  }: { disabledAt: Date | null; failingSince: Date | null },
  now: Date,
): WebhookEndpointHealth {
  if (disabledAt !== null) return { kind: "disabled" };
  if (failingSince === null) return { kind: "active" };
  return {
    kind: "failing",
    since: failingSince,
    disablesAt: new Date(
      failingSince.getTime() + WEBHOOK_ENDPOINT_HEALTH_WINDOW_MS,
    ),
    disablesAtNextFailure: isWebhookEndpointDueForDisabling(failingSince, now),
  };
}
