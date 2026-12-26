import { NotFoundError } from "@/server/errors/domain-errors";
import { isApiV1Enabled as readApiV1Switch } from "@/server/api-tokens/is-api-v1-enabled";
import { isCloud } from "@/utils/environment/env";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import type { WebhookManager } from "../_types/webhook-manager";
import { isWebhookPayloadVersionEnded } from "../_helpers/is-webhook-payload-version-ended";
import { WebhookPayloadVersionEndedError } from "../_helpers/webhook-refusal-errors";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRead } from "./_webhook-endpoint-row";
import type {
  StoredWebhookEndpoint,
  WebhookEndpointChanges,
  WebhookEndpointStore,
} from "./_webhook-endpoint-store";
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
 * description clears it. `disabled` pauses or enables it.
 */
export type UpdateWebhookEndpointPatch = {
  endpointId: string;
  url?: string;
  description?: string | null;
  eventTypes?: UpdateWebhookEndpointInput["eventTypes"];
  coversAllProjects?: boolean;
  projectIds?: string[];
  disabled?: boolean;
};

/**
 * The Disabled state to write, or undefined when it stays as it is. Disabling
 * records who did it, Member or token; enabling works whoever disabled it,
 * but never a version 1 endpoint once REST API v1 is off.
 */
function getNextState(
  disabled: boolean | undefined,
  endpoint: StoredWebhookEndpoint,
  manager: WebhookManager,
  { now, isApiV1Enabled }: { now: Date; isApiV1Enabled: boolean },
): WebhookEndpointChanges["state"] {
  // The value it already has changes nothing and succeeds.
  if (disabled === undefined || disabled === (endpoint.disabledAt !== null)) {
    return undefined;
  }
  if (!disabled) {
    if (isWebhookPayloadVersionEnded(endpoint.payloadVersion, isApiV1Enabled)) {
      throw new WebhookPayloadVersionEndedError();
    }
    return "enabled";
  }
  return "apiToken" in manager
    ? {
        disabledAt: now,
        disabledById: null,
        disabledByToken: {
          id: manager.apiToken.id,
          name: manager.apiToken.name,
        },
      }
    : { disabledAt: now, disabledById: manager.userId, disabledByToken: null };
}

/**
 * Corrects an endpoint's URL, description, Webhook event types, coverage and
 * Disabled state for a Member or an API token, with the input rules of
 * registration, the types among those of its own Payload version. Every
 * given field is checked before anything is written, in one write. Leaves
 * the Signing secret and the Payload version as they are, the health fields
 * too unless it enables, and returns the endpoint as a read shows it.
 */
export async function updateWebhookEndpoint(
  {
    endpointId,
    url,
    description,
    eventTypes,
    coversAllProjects,
    projectIds = [],
    disabled,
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

  const state = getNextState(disabled, endpoint, manager, {
    now: now(),
    isApiV1Enabled,
  });

  let nextDescription = endpoint.description;
  if (description !== undefined) {
    // A blank description is stored as none, like `null`.
    nextDescription = description === "" ? null : description;
  }

  const edits = [url, description, eventTypes, coversAllProjects].some(
    (field) => field !== undefined,
  );
  if (edits || state !== undefined) {
    await store.updateEndpoint({
      endpointId: endpoint.id,
      url: url ?? endpoint.url,
      description: nextDescription,
      eventTypes: eventTypes ?? endpoint.eventTypes,
      coversAllProjects: coversAllProjects ?? endpoint.coversAllProjects,
      projectIds: chosenProjectIds,
      state,
    });
  }

  const updated = await store.findEndpoint(endpoint.id);
  // Deleted by another request between the write and the read.
  if (!updated) {
    throw new NotFoundError("Endpoint not found.");
  }
  return toWebhookEndpointRead(updated, now(), isApiV1Enabled);
}
