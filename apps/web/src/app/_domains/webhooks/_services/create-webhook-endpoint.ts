import {
  ConflictError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { isCloud } from "@/utils/environment/env";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { CreateWebhookEndpointInput } from "./create-webhook-endpoint.schema";
import { getWebhookEndpointUrlRefusal } from "./get-webhook-endpoint-url-refusal";
import { requireAcceptedWebhookEndpointUrl } from "./require-accepted-webhook-endpoint-url";
import { requireWebhookEndpointProjects } from "./require-webhook-endpoint-projects";
import { requireWebhookManager } from "./require-webhook-manager";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import {
  isWebhooksConfigured,
  signingSecretCipher,
  type SigningSecretCipher,
} from "./signing-secret-crypto";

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
 * Registers a Webhook endpoint with its coverage and a first Signing secret,
 * and returns the secret's plain value: the only read besides reveal that
 * does. Checks run cheapest first, the URL check last since it may wait on DNS.
 */
export async function createWebhookEndpoint(
  {
    organizationId,
    url,
    description,
    eventTypes,
    coversAllProjects,
    projectIds,
    userId,
  }: CreateWebhookEndpointInput & { userId: string },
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
  await requireWebhookManager({ organizationId, userId }, store);

  await requireWebhooksFeature(organizationId, hasWebhooksFeature);

  if (!isConfigured) {
    throw new PreconditionFailedError(
      "Webhooks are not configured on this instance. Set WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY to enable them.",
    );
  }

  // No lock: two concurrent creations may pass the ceiling by one (#654).
  if (
    onCloud &&
    (await store.countEndpoints(organizationId)) >= WEBHOOK_ENDPOINT_CEILING
  ) {
    throw new ConflictError(
      "This organization has the maximum number of webhook endpoints. Delete one before adding another.",
    );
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

  const endpoint = await store.createEndpoint({
    organizationId,
    url,
    description: description === "" ? null : description,
    eventTypes,
    coversAllProjects,
    projectIds: chosenProjectIds,
    createdById: userId,
    createdAt: now(),
    secretEncrypted: cipher.encrypt(signingSecret),
  });

  return { endpoint: { id: endpoint.id, url: endpoint.url }, signingSecret };
}

export type CreateWebhookEndpointOutput = Awaited<
  ReturnType<typeof createWebhookEndpoint>
>;
