import { NotFoundError } from "@/server/errors/domain-errors";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { GetWebhookSigningSecretInput } from "./get-webhook-signing-secret.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import {
  isWebhooksConfigured,
  signingSecretCipher,
  type SigningSecretCipher,
} from "./signing-secret-crypto";

type GetWebhookSigningSecretDependencies = {
  store: WebhookEndpointStore;
  cipher: SigningSecretCipher;
  isConfigured: boolean;
};

/**
 * The plain value of the endpoint's current Signing secret, the only read
 * that returns it after creation. Never the previous secret's value, during
 * an overlap. Reading, so allowed on a Plan without webhooks.
 */
export async function getWebhookSigningSecret(
  { endpointId, userId }: GetWebhookSigningSecretInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    cipher = signingSecretCipher,
    isConfigured = isWebhooksConfigured(),
  }: Partial<GetWebhookSigningSecretDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );
  requireWebhooksConfigured(isConfigured);

  const secretEncrypted = await store.findCurrentSigningSecret(endpoint.id);
  if (secretEncrypted === null) {
    throw new NotFoundError("Signing secret not found.");
  }

  return { signingSecret: cipher.decrypt(secretEncrypted) };
}

export type GetWebhookSigningSecretOutput = Awaited<
  ReturnType<typeof getWebhookSigningSecret>
>;
