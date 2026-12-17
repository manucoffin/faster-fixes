import { generateSigningSecret } from "../_helpers/generate-signing-secret";
import { getSigningSecretRotation } from "../_helpers/get-signing-secret-rotation";
import type { WebhookManager } from "../_types/webhook-manager";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import type { RotateWebhookSigningSecretInput } from "./rotate-webhook-signing-secret.schema";
import {
  isWebhooksConfigured,
  signingSecretCipher,
  type SigningSecretCipher,
} from "./signing-secret-crypto";

type RotateWebhookSigningSecretDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  cipher: SigningSecretCipher;
  isConfigured: boolean;
};

/**
 * Replaces the current Signing secret: it stays valid for 24 hours and a new
 * current secret is created. Inside an open overlap the oldest secret is
 * dropped at once, so an endpoint never holds more than two. For a Member or
 * an API token. Returns the new secret's plain value and when the previous
 * one expires.
 */
export async function rotateWebhookSigningSecret(
  { endpointId, ...manager }: RotateWebhookSigningSecretInput & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    cipher = signingSecretCipher,
    isConfigured = isWebhooksConfigured(),
  }: Partial<RotateWebhookSigningSecretDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);
  requireWebhooksConfigured(isConfigured);

  const rotatedAt = now();
  const rotation = getSigningSecretRotation(
    await store.listSigningSecretStates(endpoint.id),
    rotatedAt,
  );
  const signingSecret = generateSigningSecret();

  await store.rotateSigningSecret({
    endpointId: endpoint.id,
    ...rotation,
    secretEncrypted: cipher.encrypt(signingSecret),
    createdAt: rotatedAt,
  });

  return {
    signingSecret,
    previousExpiresAt: rotation.replacedId ? rotation.replacedExpiresAt : null,
  };
}
