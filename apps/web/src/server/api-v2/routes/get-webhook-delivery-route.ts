import { z } from "@hono/zod-openapi";

import { getWebhookDelivery } from "@/app/_domains/webhooks/_services/get-webhook-delivery";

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

export const getWebhookDeliveryRoute = createApiV2Route({
  method: "get",
  path: "/webhook_endpoints/{id}/deliveries/{delivery_id}",
  operationId: "getWebhookDelivery",
  tags: ["Webhook endpoints"],
  summary: "Read a Delivery",
  description:
    "Returns one Delivery of a Webhook endpoint with the body it sends and its Attempts: what was sent and what the receiver answered. The body holds Feedback content, Internal notes included, which `webhooks:read` reads without `feedbacks:read`. It works on every Plan. A Delivery of another endpoint answers `404`. The token must cover every Project of the Organization.",
  scopes: ["webhooks:read"],
  request: {
    params: WebhookEndpointIdParamsSchema.extend({
      delivery_id: z.string().openapi({
        param: { name: "delivery_id", in: "path" },
        description: "The id of the Delivery.",
        example: WEBHOOK_DELIVERY_DETAIL_EXAMPLE.id,
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Delivery, its payload and its Attempts.",
      content: {
        "application/json": {
          schema: WebhookDeliveryDetailSchema,
          example: WEBHOOK_DELIVERY_DETAIL_EXAMPLE,
        },
      },
    },
    400: {
      description: "A query parameter is unknown.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:read` (`insufficient_scope`), or is restricted to some Projects (`full_project_coverage_required`).",
      content: problemContent,
    },
    404: {
      description:
        "No Webhook endpoint of the Organization has this id, or the endpoint has no Delivery with this id.",
      content: problemContent,
    },
  },
});

/** One Delivery of a Webhook endpoint of the token's Organization. */
export async function readWebhookDelivery(
  { id, delivery_id }: { id: string; delivery_id: string },
  apiToken: AuthenticatedApiToken,
) {
  const delivery = await getWebhookDelivery({
    endpointId: id,
    deliveryId: delivery_id,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
  return serializeWebhookDeliveryDetail(delivery);
}
