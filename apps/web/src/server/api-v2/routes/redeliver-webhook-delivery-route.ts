import { z } from "@hono/zod-openapi";

import { getWebhookDelivery } from "@/app/_domains/webhooks/_services/get-webhook-delivery";
import { redeliverWebhookDelivery } from "@/app/_domains/webhooks/_services/redeliver-webhook-delivery";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import {
  WEBHOOK_DELIVERY_DETAIL_EXAMPLE,
  WebhookDeliveryDetailSchema,
  serializeWebhookDeliveryDetail,
} from "./webhook-delivery-schema";
import { toWebhookManager } from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";
import { WebhookEndpointIdParamsSchema } from "./webhook-signing-secret-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

/** The Delivery of the reference, sent again once the receiver was fixed. */
const WEBHOOK_REDELIVERED_EXAMPLE = {
  ...WEBHOOK_DELIVERY_DETAIL_EXAMPLE,
  status: "succeeded",
  attempt_count: 2,
  completed_at: "2026-12-03T09:12:00.180Z",
  attempts: [
    ...WEBHOOK_DELIVERY_DETAIL_EXAMPLE.attempts,
    {
      id: "2c4e6a8c-0e2a-4c6e-8a0c-2e4a6c8e0a2c",
      attempted_at: "2026-12-03T09:12:00.000Z",
      manual: true,
      duration_ms: 180,
      response_status: 200,
      failure_reason: null,
      response_body: "ok",
      request_headers: {
        "content-type": "application/json",
        "webhook-id": "evt_2kq8Xb4mT9pW",
        "webhook-timestamp": "1764753120",
        "webhook-signature": "v1,3sQf0dVnF8m1bKc7Yw4tPz2Lh9eRj6uAo5iXgNyTqBk=",
      },
    },
  ],
} satisfies z.infer<typeof WebhookDeliveryDetailSchema>;

export const redeliverWebhookDeliveryRoute = createApiV2Route({
  method: "post",
  path: "/webhook_endpoints/{id}/deliveries/{delivery_id}/redeliver",
  operationId: "redeliverWebhookDelivery",
  tags: ["Webhook endpoints"],
  summary: "Redeliver a Delivery",
  description:
    "Sends a Delivery again at once, as one manual Attempt: the same Webhook event, with the same `id` and body, signed again with the endpoint's valid Signing secrets. A receiver that deduplicates by `id` handles it once. The answer waits for the Attempt, at most its 10 second timeout, and is `200` whatever the receiver answered: read the last of `attempts`. A success completes a Delivery still `retrying`; a failure leaves its schedule as it was. The Plan must include webhooks. The token must cover every Project of the Organization. Takes no body.",
  scopes: ["webhooks:write"],
  request: {
    params: WebhookEndpointIdParamsSchema.extend({
      delivery_id: z.string().openapi({
        param: { name: "delivery_id", in: "path" },
        description: "The id of the Delivery.",
        example: WEBHOOK_DELIVERY_DETAIL_EXAMPLE.id,
      }),
    }),
  },
  responses: {
    200: {
      description:
        "The Delivery, its payload and its Attempts, the new one last, with what the receiver answered.",
      content: {
        "application/json": {
          schema: WebhookDeliveryDetailSchema,
          example: WEBHOOK_REDELIVERED_EXAMPLE,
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
      description:
        "No Webhook endpoint of the Organization has this id, or the endpoint has no Delivery with this id.",
      content: problemContent,
    },
    409: {
      description:
        "The Delivery cannot be sent again: it has not made its first Attempt yet (`delivery_pending`), it is a test (`test_delivery`), its payload was deleted with its Feedback, its Reviewer or its Project (`payload_deleted`), or the endpoint is Disabled (`webhook_endpoint_disabled`).",
      content: problemContent,
    },
    503: {
      description:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing (`webhooks_not_configured`).",
      content: problemContent,
    },
  },
});

/**
 * Sends a Delivery of a Webhook endpoint of the token's Organization again
 * and returns it as the log reads it, the new Attempt included.
 */
export async function postWebhookRedelivery(
  { id, delivery_id }: { id: string; delivery_id: string },
  apiToken: AuthenticatedApiToken,
) {
  const manager = toWebhookManager(apiToken);
  const target = { endpointId: id, deliveryId: delivery_id, ...manager };
  await redeliverWebhookDelivery(target).catch(rethrowWebhookRefusal);
  return serializeWebhookDeliveryDetail(
    await getWebhookDelivery(target).catch(rethrowWebhookRefusal),
  );
}
