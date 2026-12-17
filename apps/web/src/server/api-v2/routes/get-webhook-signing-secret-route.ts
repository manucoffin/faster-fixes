import { getWebhookSigningSecret } from "@/app/_domains/webhooks/_services/get-webhook-signing-secret";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { toWebhookManager } from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";
import {
  WEBHOOK_SIGNING_SECRET_EXAMPLE,
  WebhookEndpointIdParamsSchema,
  WebhookSigningSecretSchema,
  serializeWebhookSigningSecret,
} from "./webhook-signing-secret-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getWebhookSigningSecretRoute = createApiV2Route({
  method: "get",
  path: "/webhook_endpoints/{id}/signing_secret",
  operationId: "getWebhookSigningSecret",
  tags: ["Webhook endpoints"],
  summary: "Read a Webhook endpoint's Signing secret",
  description:
    "Returns the current Signing secret of a Webhook endpoint, so a lost value does not force a rotation, and when the previous one expires during an overlap. The previous value is never returned. Reading needs `webhooks:write`, since the secret lets its holder sign requests: a monitoring token holding `webhooks:read` cannot. Allowed on every Plan. The token must cover every Project of the Organization.",
  scopes: ["webhooks:write"],
  request: { params: WebhookEndpointIdParamsSchema },
  responses: {
    200: {
      description: "The current Signing secret.",
      content: {
        "application/json": {
          schema: WebhookSigningSecretSchema,
          example: WEBHOOK_SIGNING_SECRET_EXAMPLE,
        },
      },
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:write` (`insufficient_scope`), or is restricted to some Projects (`full_project_coverage_required`).",
      content: problemContent,
    },
    404: {
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
    503: {
      description:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing (`webhooks_not_configured`).",
      content: problemContent,
    },
  },
});

/** The current Signing secret of a Webhook endpoint of the token's Organization. */
export async function readWebhookSigningSecret(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  return serializeWebhookSigningSecret(
    await getWebhookSigningSecret({
      endpointId: id,
      ...toWebhookManager(apiToken),
    }).catch(rethrowWebhookRefusal),
  );
}
