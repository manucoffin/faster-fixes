import { getValidSigningSecrets } from "../_helpers/get-valid-signing-secrets";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRow } from "./_webhook-endpoint-row";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { GetWebhookEndpointInput } from "./get-webhook-endpoint.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type GetWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  isConfigured: boolean;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
};

/**
 * One Webhook endpoint as its page shows it: the list row, who disabled it
 * and when, whether a Signing secret overlap is open, and which actions the
 * endpoint's own Organization's Plan and the instance allow. Never a secret
 * value. Allowed on every Plan and while the encryption key is missing.
 */
export async function getWebhookEndpoint(
  { endpointId, userId }: GetWebhookEndpointInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    isConfigured = isWebhooksConfigured(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
  }: Partial<GetWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );

  const at = now();
  const secrets = await store.listSigningSecretStates(endpoint.id);
  // A valid secret with an expiry is the previous one, inside its overlap.
  const previous = getValidSigningSecrets(secrets, at).find(
    (secret) => secret.expiresAt !== null,
  );

  return {
    ...toWebhookEndpointRow(endpoint, at),
    disabled: endpoint.disabledAt
      ? {
          at: endpoint.disabledAt,
          cause:
            endpoint.disabledCause === "member"
              ? ("member" as const)
              : ("faster_fixes" as const),
          byUserName: endpoint.disabledBy?.name ?? null,
        }
      : null,
    signingSecret: {
      previousExpiresAt: previous?.expiresAt ?? null,
    },
    isConfigured,
    hasWebhooksFeature: await hasWebhooksFeature(endpoint.organizationId),
  };
}

export type GetWebhookEndpointOutput = Awaited<
  ReturnType<typeof getWebhookEndpoint>
>;
