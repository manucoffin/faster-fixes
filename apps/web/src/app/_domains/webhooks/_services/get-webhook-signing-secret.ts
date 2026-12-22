import { NotFoundError } from "@/server/errors/domain-errors";
import { getValidSigningSecrets } from "../_helpers/get-valid-signing-secrets";
import type { WebhookManager } from "../_types/webhook-manager";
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
  now: () => Date;
  cipher: SigningSecretCipher;
  isConfigured: boolean;
};

/**
 * The plain value of the endpoint's current Signing secret, the only read
 * that returns it after creation, for a Member or an API token, and when the
 * previous secret expires during an overlap. Never the previous secret's
 * value. Reading, so allowed on a Plan without webhooks.
 */
export async function getWebhookSigningSecret(
  { endpointId, ...manager }: GetWebhookSigningSecretInput & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    cipher = signingSecretCipher,
    isConfigured = isWebhooksConfigured(),
  }: Partial<GetWebhookSigningSecretDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    store,
  );
  requireWebhooksConfigured(isConfigured);

  const secretEncrypted = await store.findCurrentSigningSecret(endpoint.id);
  if (secretEncrypted === null) {
    throw new NotFoundError("Signing secret not found.");
  }

  const secrets = await store.listSigningSecretStates(endpoint.id);
  // A valid secret with an expiry is the previous one, inside its overlap.
  const previous = getValidSigningSecrets(secrets, now()).find(
    (secret) => secret.expiresAt !== null,
  );

  return {
    signingSecret: cipher.decrypt(secretEncrypted),
    previousExpiresAt: previous?.expiresAt ?? null,
  };
}

export type GetWebhookSigningSecretOutput = Awaited<
  ReturnType<typeof getWebhookSigningSecret>
>;
