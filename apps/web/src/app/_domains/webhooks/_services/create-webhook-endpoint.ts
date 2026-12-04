import { checkFeatureAccess } from "@/server/auth/subscription";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { getWebhookEndpointUrlRefusalMessage } from "../_helpers/get-webhook-endpoint-url-refusal-message";
import { WEBHOOK_ENDPOINT_CEILING } from "../_helpers/webhook-limits";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { CreateWebhookEndpointInput } from "./create-webhook-endpoint.schema";
import { getWebhookEndpointUrlRefusal } from "./get-webhook-endpoint-url-refusal";
import { requireWebhookManager } from "./require-webhook-manager";
import {
  isWebhooksConfigured,
  signingSecretCipher,
  type SigningSecretCipher,
} from "./signing-secret-crypto";
import { WebhookEndpointUrlRefusedError } from "./webhook-endpoint-url-refused-error";

type CreateWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  getUrlRefusal: (url: string) => Promise<WebhookEndpointUrlRefusal | null>;
  cipher: SigningSecretCipher;
  isConfigured: boolean;
  isCloud: boolean;
};

const hasWebhooksFeatureInPlan = async (organizationId: string) =>
  (await checkFeatureAccess(organizationId, "webhooks", prisma)).allowed;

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

  if (!(await hasWebhooksFeature(organizationId))) {
    throw new ForbiddenError("Webhooks are available on Pro and Agency.");
  }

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

  const chosenProjectIds = coversAllProjects ? [] : [...new Set(projectIds)];
  if (chosenProjectIds.length > 0) {
    const found = await store.findProjectIds({
      organizationId,
      projectIds: chosenProjectIds,
    });
    if (found.length !== chosenProjectIds.length) {
      throw new NotFoundError("Project not found.");
    }
  }

  const refusal = await getUrlRefusal(url);
  if (refusal !== null) {
    throw new WebhookEndpointUrlRefusedError(
      refusal,
      getWebhookEndpointUrlRefusalMessage(refusal, { isCloud: onCloud }),
    );
  }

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
