import { isCloud } from "@/utils/environment/env";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRow } from "./_webhook-endpoint-row";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { ListWebhookEndpointsInput } from "./list-webhook-endpoints.schema";
import { requireWebhookManager } from "./require-webhook-manager";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type ListWebhookEndpointsDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  isCloud: boolean;
  isConfigured: boolean;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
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
    now = () => new Date(),
    isCloud: onCloud = isCloud(),
    isConfigured = isWebhooksConfigured(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
  }: Partial<ListWebhookEndpointsDependencies> = {},
) {
  await requireWebhookManager({ organizationId, userId }, store);

  const stored = await store.listEndpoints(organizationId);

  const at = now();
  const endpoints = stored.map((endpoint) =>
    toWebhookEndpointRow(endpoint, at),
  );

  return {
    endpoints,
    // Disabled endpoints count; a self-hosted instance has no ceiling.
    canAddEndpoint: !onCloud || stored.length < WEBHOOK_ENDPOINT_CEILING,
    isConfigured,
    // False on Free: the section shows the upgrade prompt and the banner.
    hasWebhooksFeature: await hasWebhooksFeature(organizationId),
  };
}

export type ListWebhookEndpointsOutput = Awaited<
  ReturnType<typeof listWebhookEndpoints>
>;
