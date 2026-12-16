import { getWebhookEndpointCoverage } from "../_helpers/get-webhook-endpoint-coverage";
import { getWebhookEndpointHealth } from "../_helpers/get-webhook-endpoint-health";
import { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";
import type { WebhookEventType } from "../_types/webhook-event-type";
import type { StoredWebhookEndpoint } from "./_webhook-endpoint-store";

/**
 * What the list row and the endpoint page header both show of an endpoint.
 * Never a secret.
 */
export function toWebhookEndpointRow(
  endpoint: StoredWebhookEndpoint,
  now: Date,
) {
  return {
    id: endpoint.id,
    url: endpoint.url,
    description: endpoint.description,
    eventTypes: endpoint.eventTypes.filter(
      (type): type is WebhookEventType =>
        WebhookEventTypeEnum.safeParse(type).success,
    ),
    coverage: getWebhookEndpointCoverage(endpoint),
    /** Fixed for the endpoint's life; 1 marks an endpoint created before v2. */
    payloadVersion: endpoint.payloadVersion,
    health: getWebhookEndpointHealth(endpoint, now),
  };
}
