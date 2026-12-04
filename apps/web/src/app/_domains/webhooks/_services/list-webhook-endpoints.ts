import { isCloud } from "@/utils/environment/env";
import { getWebhookEndpointCoverage } from "../_helpers/get-webhook-endpoint-coverage";
import { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import type { WebhookEventType } from "../_types/webhook-event-type";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { ListWebhookEndpointsInput } from "./list-webhook-endpoints.schema";
import { requireWebhookManager } from "./require-webhook-manager";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type ListWebhookEndpointsDependencies = {
  store: WebhookEndpointStore;
  isCloud: boolean;
  isConfigured: boolean;
};

/**
 * The Organization's Webhook endpoints as the Webhooks section shows them.
 * Allowed on every Plan, and while the encryption key is missing, so an
 * Organization can always see what it has.
 */
export async function listWebhookEndpoints(
  { organizationId, userId }: ListWebhookEndpointsInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    isCloud: onCloud = isCloud(),
    isConfigured = isWebhooksConfigured(),
  }: Partial<ListWebhookEndpointsDependencies> = {},
) {
  await requireWebhookManager({ organizationId, userId }, store);

  const stored = await store.listEndpoints(organizationId);

  const endpoints = stored.map((endpoint) => ({
    id: endpoint.id,
    url: endpoint.url,
    description: endpoint.description,
    eventTypes: endpoint.eventTypes.filter(
      (type): type is WebhookEventType =>
        WebhookEventTypeEnum.safeParse(type).success,
    ),
    coverage: getWebhookEndpointCoverage(endpoint),
    isDisabled: endpoint.disabledAt !== null,
  }));

  return {
    endpoints,
    // Disabled endpoints count; a self-hosted instance has no ceiling.
    canAddEndpoint: !onCloud || stored.length < WEBHOOK_ENDPOINT_CEILING,
    isConfigured,
  };
}

export type ListWebhookEndpointsOutput = Awaited<
  ReturnType<typeof listWebhookEndpoints>
>;
