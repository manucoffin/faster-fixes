import { isCloud } from "@/utils/environment/env";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { getWebhookEndpointUrlRefusal } from "./get-webhook-endpoint-url-refusal";
import { requireAcceptedWebhookEndpointUrl } from "./require-accepted-webhook-endpoint-url";
import { requirePayloadVersionEventTypes } from "./require-payload-version-event-types";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhookEndpointProjects } from "./require-webhook-endpoint-projects";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import type { UpdateWebhookEndpointInput } from "./update-webhook-endpoint.schema";

type UpdateWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  getUrlRefusal: (url: string) => Promise<WebhookEndpointUrlRefusal | null>;
  isCloud: boolean;
};

/**
 * Corrects an endpoint's URL, description, Webhook event types and coverage
 * with the input rules of registration, the types among those of its own
 * Payload version. Leaves the Signing secret, the Disabled state, the health
 * fields and the Payload version as they are.
 */
export async function updateWebhookEndpoint(
  {
    endpointId,
    url,
    description,
    eventTypes,
    coversAllProjects,
    projectIds,
    userId,
  }: UpdateWebhookEndpointInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    getUrlRefusal = (candidate) => getWebhookEndpointUrlRefusal(candidate),
    isCloud: onCloud = isCloud(),
  }: Partial<UpdateWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);

  requirePayloadVersionEventTypes(endpoint.payloadVersion, eventTypes);

  const chosenProjectIds = await requireWebhookEndpointProjects(
    { organizationId: endpoint.organizationId, coversAllProjects, projectIds },
    store,
  );

  // An unchanged URL is not checked again, so a slow DNS answer never blocks
  // a description change.
  if (url !== endpoint.url) {
    await requireAcceptedWebhookEndpointUrl(url, {
      getUrlRefusal,
      isCloud: onCloud,
    });
  }

  await store.updateEndpoint({
    endpointId: endpoint.id,
    url,
    description: description === "" ? null : description,
    eventTypes,
    coversAllProjects,
    projectIds: chosenProjectIds,
  });

  return { id: endpoint.id };
}
