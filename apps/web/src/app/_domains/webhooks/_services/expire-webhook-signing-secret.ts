import { ConflictError } from "@/server/errors/domain-errors";
import { getSigningSecretExpiry } from "../_helpers/get-signing-secret-expiry";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { ExpireWebhookSigningSecretInput } from "./expire-webhook-signing-secret.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksFeature } from "./require-webhooks-feature";

type ExpireWebhookSigningSecretDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
};

/**
 * "Expire it now": drops the previous Signing secret during its overlap, so
 * only the current one stays valid. Refused when no overlap is open. Needs no
 * encryption key: it decrypts nothing.
 */
export async function expireWebhookSigningSecret(
  { endpointId, userId }: ExpireWebhookSigningSecretInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
  }: Partial<ExpireWebhookSigningSecretDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);

  const expiry = getSigningSecretExpiry(
    await store.listSigningSecretStates(endpoint.id),
    now(),
  );
  if (expiry === null) {
    throw new ConflictError("There is no previous signing secret to expire.");
  }

  await store.deleteSigningSecrets({
    endpointId: endpoint.id,
    secretIds: expiry.deletedIds,
  });

  return { id: endpoint.id };
}
