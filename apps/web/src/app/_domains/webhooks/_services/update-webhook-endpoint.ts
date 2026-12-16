import { NotFoundError } from "@/server/errors/domain-errors";
import { isApiV1Enabled as readApiV1Switch } from "@/server/api-tokens/is-api-v1-enabled";
import { isCloud } from "@/utils/environment/env";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import type { WebhookManager } from "../_types/webhook-manager";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRead } from "./_webhook-endpoint-row";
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
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  getUrlRefusal: (url: string) => Promise<WebhookEndpointUrlRefusal | null>;
  isCloud: boolean;
  isApiV1Enabled: boolean;
};

/**
 * The fields an edit may change, each left as it is when absent. Coverage is
 * given by `coversAllProjects`, `projectIds` read with it. A blank or `null`
 * description clears it.
 */
type UpdateWebhookEndpointPatch = {
  endpointId: string;
  url?: string;
  description?: string | null;
  eventTypes?: UpdateWebhookEndpointInput["eventTypes"];
  coversAllProjects?: boolean;
  projectIds?: string[];
};

/**
 * Corrects an endpoint's URL, description, Webhook event types and coverage
 * for a Member or an API token, with the input rules of registration, the
 * types among those of its own Payload version. Every given field is checked
 * before anything is written. Leaves the Signing secret, the Disabled state,
 * the health fields and the Payload version as they are, and returns the
 * endpoint as a read shows it.
 */
export async function updateWebhookEndpoint(
  {
    endpointId,
    url,
    description,
    eventTypes,
    coversAllProjects,
    projectIds = [],
    ...manager
  }: UpdateWebhookEndpointPatch & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    getUrlRefusal = (candidate) => getWebhookEndpointUrlRefusal(candidate),
    isCloud: onCloud = isCloud(),
    isApiV1Enabled = readApiV1Switch(),
  }: Partial<UpdateWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);

  if (eventTypes !== undefined) {
    requirePayloadVersionEventTypes(endpoint.payloadVersion, eventTypes);
  }

  const chosenProjectIds =
    coversAllProjects === undefined
      ? endpoint.projects.map((project) => project.id)
      : await requireWebhookEndpointProjects(
          {
            organizationId: endpoint.organizationId,
            coversAllProjects,
            projectIds,
          },
          store,
        );

  // An unchanged URL is not checked again, so a slow DNS answer never blocks
  // a description change.
  if (url !== undefined && url !== endpoint.url) {
    await requireAcceptedWebhookEndpointUrl(url, {
      getUrlRefusal,
      isCloud: onCloud,
    });
  }

  let nextDescription = endpoint.description;
  if (description !== undefined) {
    // A blank description is stored as none, like `null`.
    nextDescription = description === "" ? null : description;
  }

  await store.updateEndpoint({
    endpointId: endpoint.id,
    url: url ?? endpoint.url,
    description: nextDescription,
    eventTypes: eventTypes ?? endpoint.eventTypes,
    coversAllProjects: coversAllProjects ?? endpoint.coversAllProjects,
    projectIds: chosenProjectIds,
  });

  const updated = await store.findEndpoint(endpoint.id);
  // Deleted by another request between the write and the read.
  if (!updated) {
    throw new NotFoundError("Endpoint not found.");
  }
  return toWebhookEndpointRead(updated, now(), isApiV1Enabled);
}
