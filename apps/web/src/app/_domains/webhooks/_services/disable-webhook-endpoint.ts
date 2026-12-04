import { ConflictError } from "@/server/errors/domain-errors";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { DisableWebhookEndpointInput } from "./disable-webhook-endpoint.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksFeature } from "./require-webhooks-feature";

type DisableWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
};

/**
 * Pauses an endpoint on purpose: nothing is sent while it is Disabled, and
 * nothing is caught up later. Records the date, the cause "member" and the
 * User. Leaves the Signing secret and the health fields as they are.
 */
export async function disableWebhookEndpoint(
  { endpointId, userId }: DisableWebhookEndpointInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
  }: Partial<DisableWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);

  if (endpoint.disabledAt !== null) {
    throw new ConflictError("This endpoint is already disabled.");
  }

  await store.disableEndpoint({
    endpointId: endpoint.id,
    disabledAt: now(),
    disabledCause: "member",
    disabledById: userId,
  });

  return { id: endpoint.id };
}
