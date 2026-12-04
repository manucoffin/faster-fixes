import { getValidSigningSecrets } from "../_helpers/get-valid-signing-secrets";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRow } from "./_webhook-endpoint-row";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { GetWebhookEndpointInput } from "./get-webhook-endpoint.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";

type GetWebhookEndpointDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
};

/**
 * One Webhook endpoint as its page shows it: the list row, who disabled it
 * and when, and whether a Signing secret overlap is open. Never a secret
 * value. Allowed on every Plan and while the encryption key is missing.
 */
export async function getWebhookEndpoint(
  { endpointId, userId }: GetWebhookEndpointInput & { userId: string },
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
  }: Partial<GetWebhookEndpointDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    store,
  );

  const secrets = await store.listSigningSecretStates(endpoint.id);
  // A valid secret with an expiry is the previous one, inside its overlap.
  const previous = getValidSigningSecrets(secrets, now()).find(
    (secret) => secret.expiresAt !== null,
  );

  return {
    ...toWebhookEndpointRow(endpoint),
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
  };
}

export type GetWebhookEndpointOutput = Awaited<
  ReturnType<typeof getWebhookEndpoint>
>;
