import { rotateWebhookSigningSecret } from "@/app/_domains/webhooks/_services/rotate-webhook-signing-secret";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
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

export const rotateWebhookSigningSecretRoute = createApiV2Route({
  method: "post",
  path: "/webhook_endpoints/{id}/signing_secret/rotate",
  operationId: "rotateWebhookSigningSecret",
  tags: ["Webhook endpoints"],
  summary: "Rotate a Webhook endpoint's Signing secret",
  description:
    "Replaces the current Signing secret with a new one and returns it. The replaced secret keeps signing requests for 24 hours, so no request is rejected while the receiver is deployed with the new one: each request carries a signature per valid secret. A rotation during an open overlap drops the oldest secret at once and restarts the 24 hours for the one just replaced. The previous value is never returned. The Plan must include webhooks. The token must cover every Project of the Organization. Takes no body.",
  scopes: ["webhooks:write"],
  request: {
    params: WebhookEndpointIdParamsSchema,
    headers: IdempotencyKeyHeaderSchema,
  },
  responses: {
    200: {
      description:
        "The new Signing secret, and when the previous one expires. A retry with the same `Idempotency-Key` gets this response back, marked `Idempotent-Replayed: true`, and rotates nothing.",
      headers: {
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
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
        "The token does not hold `webhooks:write` (`insufficient_scope`), is restricted to some Projects (`full_project_coverage_required`), or the Plan does not include webhooks (`plan_feature_unavailable`).",
      content: problemContent,
    },
    404: {
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
    409: {
      description:
        "A request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: problemContent,
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
    503: {
      description:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing (`webhooks_not_configured`).",
      content: problemContent,
    },
  },
});

/** Rotates the Signing secret of a Webhook endpoint of the token's Organization. */
export async function postWebhookSigningSecretRotation(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  return serializeWebhookSigningSecret(
    await rotateWebhookSigningSecret({
      endpointId: id,
      ...toWebhookManager(apiToken),
    }).catch(rethrowWebhookRefusal),
  );
}
