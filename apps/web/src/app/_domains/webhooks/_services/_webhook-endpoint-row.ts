import { getWebhookEndpointDisabledReason } from "../_helpers/get-webhook-endpoint-disabled-reason";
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

/**
 * Who disabled the endpoint and why, null when it is enabled. Both Faster
 * Fixes causes are stored as `faster_fixes`; `reason` tells them apart.
 */
export function toWebhookEndpointDisabled(
  endpoint: StoredWebhookEndpoint,
  isApiV1Enabled: boolean,
) {
  if (!endpoint.disabledAt) return null;
  return {
    at: endpoint.disabledAt,
    cause:
      endpoint.disabledCause === "member"
        ? ("member" as const)
        : ("faster_fixes" as const),
    reason: getWebhookEndpointDisabledReason(endpoint, isApiV1Enabled),
    byUserName: endpoint.disabledBy?.name ?? null,
    /** Set when an API token disabled it, kept once the token is deleted. */
    byTokenName: endpoint.disabledByToken?.name ?? null,
  };
}

/**
 * An endpoint as a list page and a read both return it: the row, its
 * Disabled state, and the dates the API publishes.
 */
export function toWebhookEndpointRead(
  endpoint: StoredWebhookEndpoint,
  now: Date,
  isApiV1Enabled: boolean,
) {
  return {
    ...toWebhookEndpointRow(endpoint, now),
    disabled: toWebhookEndpointDisabled(endpoint, isApiV1Enabled),
    failingSince: endpoint.failingSince,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
  };
}
