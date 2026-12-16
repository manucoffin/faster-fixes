import { isApiV1Enabled as readApiV1Switch } from "@/server/api-tokens/is-api-v1-enabled";
import { ConflictError } from "@/server/errors/domain-errors";
import { isWebhookPayloadVersionEnded } from "../_helpers/is-webhook-payload-version-ended";
import { WebhookPayloadVersionEndedError } from "../_helpers/webhook-refusal-errors";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { EnableWebhookEndpointInput } from "./enable-webhook-endpoint.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksFeature } from "./require-webhooks-feature";

type EnableWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  isApiV1Enabled: boolean;
};

/**
 * Brings a Disabled endpoint back, whoever disabled it. Resets the health
 * fields so the failure clock restarts and the endpoint is not disabled
 * again at its first failure. Leaves the Signing secret as it is. Refuses a
 * version 1 endpoint while REST API v1 is turned off.
 */
export async function enableWebhookEndpoint(
  { endpointId, userId }: EnableWebhookEndpointInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    isApiV1Enabled = readApiV1Switch(),
  }: Partial<EnableWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);

  if (endpoint.disabledAt === null) {
    throw new ConflictError("This endpoint is not disabled.");
  }
  if (isWebhookPayloadVersionEnded(endpoint.payloadVersion, isApiV1Enabled)) {
    throw new WebhookPayloadVersionEndedError();
  }

  await store.enableEndpoint(endpoint.id);

  return { id: endpoint.id };
}
