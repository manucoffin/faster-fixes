import { z } from "@hono/zod-openapi";

import { WebhookEventTypeEnum } from "@/app/_domains/webhooks";
import { getWebhookDelivery } from "@/app/_domains/webhooks/_services/get-webhook-delivery";
import { sendWebhookTestEvent } from "@/app/_domains/webhooks/_services/send-webhook-test-event";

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

const WebhookTestEventSchema = z
  .object({
    type: WebhookEventTypeEnum.optional().openapi({
      description:
        "One of the endpoint's `event_types`. Left out, the first of them.",
      example: "comment.created",
    }),
  })
  .strict()
  .openapi("WebhookTestEvent");

type WebhookTestEvent = z.infer<typeof WebhookTestEventSchema>;

/** The test Delivery the reference shows, answered by the receiver. */
const WEBHOOK_TEST_DELIVERY_EXAMPLE = {
  ...WEBHOOK_DELIVERY_DETAIL_EXAMPLE,
  id: "7c9e1b3d-5f7a-4c9e-8b1d-3f5a7c9e1b3d",
  event: {
    id: "evt_test_8f2a6c4e1b3d5f7a9c0e2b4d6f8a1c3e",
    type: "comment.created",
  },
  status: "succeeded",
  test: true,
  completed_at: "2026-12-16T10:00:00.240Z",
  created_at: "2026-12-16T10:00:00.000Z",
  payload: {
    ...WEBHOOK_DELIVERY_DETAIL_EXAMPLE.payload,
    id: "evt_test_8f2a6c4e1b3d5f7a9c0e2b4d6f8a1c3e",
    created_at: "2026-12-16T10:00:00.000Z",
  },
  attempts: [
    {
      id: "1b3d5f7a-9c1e-4b3d-8f7a-9c1e3b5d7f9a",
      attempted_at: "2026-12-16T10:00:00.000Z",
      manual: true,
      duration_ms: 240,
      response_status: 200,
      failure_reason: null,
      response_body: "ok",
      request_headers: {
        "content-type": "application/json",
        "webhook-id": "evt_test_8f2a6c4e1b3d5f7a9c0e2b4d6f8a1c3e",
        "webhook-timestamp": "1797328800",
        "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
      },
    },
  ],
} satisfies z.infer<typeof WebhookDeliveryDetailSchema>;

export const testWebhookEndpointRoute = createApiV2Route({
  method: "post",
  path: "/webhook_endpoints/{id}/test",
  operationId: "testWebhookEndpoint",
  tags: ["Webhook endpoints"],
  summary: "Send a test event to a Webhook endpoint",
  description:
    "Sends a test event of one of the endpoint's types at once, in its Payload version, signed like every request, with an `evt_test_` id and every key filled on a fictitious Feedback. It works on a Disabled endpoint, to check a fix before enabling it. The answer waits for the one Attempt, at most its 10 second timeout, and is `200` whatever the receiver answered: read `attempts[0]`. A test is never retried, never changes the endpoint's health and never sends an email. The Plan must include webhooks. The token must cover every Project of the Organization.",
  scopes: ["webhooks:write"],
  request: {
    params: WebhookEndpointIdParamsSchema,
    body: {
      required: false,
      content: {
        "application/json": {
          schema: WebhookTestEventSchema,
          example: { type: "comment.created" },
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "The test Delivery, its payload and its one Attempt, with what the receiver answered.",
      content: {
        "application/json": {
          schema: WebhookDeliveryDetailSchema,
          example: WEBHOOK_TEST_DELIVERY_EXAMPLE,
        },
      },
    },
    400: {
      description:
        "The body has an unknown field, or `type` is not one of the endpoint's `event_types` (`validation_failed`, pointed at `#/type`).",
      content: problemContent,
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
    503: {
      description:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing (`webhooks_not_configured`).",
      content: problemContent,
    },
  },
});

/**
 * Sends a test event to a Webhook endpoint of the token's Organization and
 * returns its test Delivery as the log reads it.
 */
export async function postWebhookTestEvent(
  id: string,
  // The body is optional: a request without one is read as undefined here
  // and tests the endpoint's first type.
  body: WebhookTestEvent | undefined,
  apiToken: AuthenticatedApiToken,
) {
  const manager = toWebhookManager(apiToken);
  const { deliveryId } = await sendWebhookTestEvent({
    endpointId: id,
    type: body?.type,
    ...manager,
  }).catch(rethrowWebhookRefusal);
  return serializeWebhookDeliveryDetail(
    await getWebhookDelivery({ endpointId: id, deliveryId, ...manager }).catch(
      rethrowWebhookRefusal,
    ),
  );
}
