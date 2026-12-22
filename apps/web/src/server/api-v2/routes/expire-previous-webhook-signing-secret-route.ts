import { expireWebhookSigningSecret } from "@/app/_domains/webhooks/_services/expire-webhook-signing-secret";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { toWebhookManager } from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";
import { WebhookEndpointIdParamsSchema } from "./webhook-signing-secret-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const expirePreviousWebhookSigningSecretRoute = createApiV2Route({
  method: "delete",
  path: "/webhook_endpoints/{id}/signing_secret/previous",
  operationId: "expirePreviousWebhookSigningSecret",
  tags: ["Webhook endpoints"],
  summary: "Expire a Webhook endpoint's previous Signing secret",
  description:
    "Ends the overlap opened by a rotation at once: the previous Signing secret stops signing requests and only the current one stays valid, which closes a leak without waiting 24 hours. Works while webhooks are not configured, since nothing is decrypted. The Plan must include webhooks. The token must cover every Project of the Organization.",
  scopes: ["webhooks:write"],
  request: { params: WebhookEndpointIdParamsSchema },
  responses: {
    204: { description: "The previous Signing secret is expired." },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:write` (`insufficient_scope`), is restricted to some Projects (`full_project_coverage_required`), or the Plan does not include webhooks (`plan_feature_unavailable`).",
      content: problemContent,
    },
    404: {
      description:
        "No Webhook endpoint of the Organization has this id, or no overlap is open, so there is no previous Signing secret.",
      content: problemContent,
    },
  },
});

/** Expires the previous Signing secret of a Webhook endpoint of the token's Organization. */
export async function removePreviousWebhookSigningSecret(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  await expireWebhookSigningSecret({
    endpointId: id,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
}
