import { isCloud } from "@/utils/environment/env";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION } from "../_helpers/webhook-event-type";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import type { WebhookManager } from "../_types/webhook-manager";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRead } from "./_webhook-endpoint-row";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { CreateWebhookEndpointInput } from "./create-webhook-endpoint.schema";
import { getWebhookEndpointUrlRefusal } from "./get-webhook-endpoint-url-refusal";
import { requireAcceptedWebhookEndpointUrl } from "./require-accepted-webhook-endpoint-url";
import { requirePayloadVersionEventTypes } from "./require-payload-version-event-types";
import { requireWebhookEndpointProjects } from "./require-webhook-endpoint-projects";
import { requireWebhookManager } from "./require-webhook-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import {
  isWebhooksConfigured,
  signingSecretCipher,
  type SigningSecretCipher,
} from "./signing-secret-crypto";
import { WebhookEndpointLimitReachedError } from "../_helpers/webhook-refusal-errors";

type CreateWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  getUrlRefusal: (url: string) => Promise<WebhookEndpointUrlRefusal | null>;
  cipher: SigningSecretCipher;
  isConfigured: boolean;
  isCloud: boolean;
};

/**
 * Registers a Webhook endpoint in Payload version 2, with its coverage and a
 * first Signing secret, and returns the secret's plain value: the only read besides reveal that
 * does. Checks run cheapest first, the URL check last since it may wait on DNS.
 * A Member is recorded as its creator; a token leaves it unrecorded.
 */
export async function createWebhookEndpoint(
  {
    organizationId,
    url,
    description,
    eventTypes,
    coversAllProjects,
    projectIds,
    ...manager
  }: CreateWebhookEndpointInput & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    getUrlRefusal = (candidate) => getWebhookEndpointUrlRefusal(candidate),
    cipher = signingSecretCipher,
    isConfigured = isWebhooksConfigured(),
    isCloud: onCloud = isCloud(),
  }: Partial<CreateWebhookEndpointDependencies> = {},
) {
  await requireWebhookManager({ organizationId, ...manager }, store);

  await requireWebhooksFeature(organizationId, hasWebhooksFeature);

  requireWebhooksConfigured(isConfigured);

  requirePayloadVersionEventTypes(
    NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION,
    eventTypes,
  );

  // No lock: two concurrent creations may pass the ceiling by one (#654).
  if (onCloud) {
    const current = await store.countEndpoints(organizationId);
    if (current >= WEBHOOK_ENDPOINT_CEILING) {
      throw new WebhookEndpointLimitReachedError(
        WEBHOOK_ENDPOINT_CEILING,
        current,
      );
    }
  }

  const chosenProjectIds = await requireWebhookEndpointProjects(
    { organizationId, coversAllProjects, projectIds },
    store,
  );

  await requireAcceptedWebhookEndpointUrl(url, {
    getUrlRefusal,
    isCloud: onCloud,
  });

  const signingSecret = generateSigningSecret();
  const at = now();

  const endpoint = await store.createEndpoint({
    organizationId,
    url,
    description: description === "" ? null : description,
    eventTypes,
    coversAllProjects,
    projectIds: chosenProjectIds,
    payloadVersion: NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION,
    createdById: "userId" in manager ? manager.userId : null,
    createdAt: at,
    secretEncrypted: cipher.encrypt(signingSecret),
  });

  return {
    // A new endpoint is enabled, so the API v1 switch decides nothing here.
    endpoint: toWebhookEndpointRead(endpoint, at, true),
    signingSecret,
  };
}

export type CreateWebhookEndpointOutput = Awaited<
  ReturnType<typeof createWebhookEndpoint>
>;
