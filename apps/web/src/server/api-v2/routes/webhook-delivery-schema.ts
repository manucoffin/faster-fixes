import { z } from "@hono/zod-openapi";

import { WebhookEventTypeEnum } from "@/app/_domains/webhooks";

import { COMMENT_EXAMPLE } from "./comment-schema";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import { WEBHOOK_ENDPOINT_EXAMPLE } from "./webhook-endpoint-schema";

export const WEBHOOK_DELIVERY_STATUSES = [
  "pending",
  "retrying",
  "succeeded",
  "failed",
] as const;

const STOP_REASONS = [
  "endpoint_disabled",
  "payload_deleted",
  "runner_gave_up",
] as const;

const WebhookDeliveryStatusSchema = z
  .enum(WEBHOOK_DELIVERY_STATUSES)
  .openapi("WebhookDeliveryStatus", {
    description:
      "Where the Delivery stands: `pending` until its first Attempt, `retrying` between failed Attempts, then `succeeded` or `failed` for good.",
    example: "failed",
  });

export const WebhookDeliverySchema = z
  .object({
    id: z.string().openapi({
      description: "The `{delivery_id}` of the Delivery operations.",
      example: "5b7d9f1a-3c5e-4a7b-9d1f-2e4a6c8e0b2d",
    }),
    webhook_endpoint_id: z.string().openapi({
      description: "The Webhook endpoint it is sent to.",
      example: WEBHOOK_ENDPOINT_EXAMPLE.id,
    }),
    event: z
      .object({
        id: z.string().openapi({
          description:
            "The Webhook event's `id`, the same in the body of every Attempt and on every endpoint it reached. Use it to deduplicate.",
          example: "evt_2kq8Xb4mT9pW",
        }),
        type: WebhookEventTypeEnum,
      })
      .openapi({ description: "The Webhook event it carries." }),
    status: WebhookDeliveryStatusSchema,
    test: z.boolean().openapi({
      description:
        "Whether it carries a test event, sent on request and never retried.",
      example: false,
    }),
    attempt_count: z.number().int().openapi({
      description: "Its Attempts so far, automatic and manual together.",
      example: 8,
    }),
    stop_reason: z.enum(STOP_REASONS).nullable().openapi({
      description:
        "Why it failed before its Attempts ran out: `endpoint_disabled`, `payload_deleted` when the Feedback, its Reviewer or its Project was deleted, or `runner_gave_up`. `null` otherwise, including a Delivery whose last Attempt failed.",
      example: null,
    }),
    next_attempt_at: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. When the next automatic Attempt is due while `retrying`, `null` otherwise.",
      example: null,
    }),
    completed_at: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. When it `succeeded` or `failed`, `null` while under way.",
      example: "2026-12-03T08:41:12.000Z",
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-12-02T10:15:04.000Z",
    }),
  })
  .openapi("WebhookDelivery");

type ApiV2WebhookDelivery = z.infer<typeof WebhookDeliverySchema>;

const WebhookAttemptSchema = z
  .object({
    id: z.string().openapi({ example: "9a1c3e5f-7b9d-4f1a-8c3e-5a7c9e1b3d5f" }),
    attempted_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-12-03T08:41:02.000Z",
    }),
    manual: z.boolean().openapi({
      description:
        "Whether it was requested, by a redelivery or a test, rather than scheduled.",
      example: false,
    }),
    duration_ms: z.number().int().nullable().openapi({
      description: "How long the request took, `null` when not measured.",
      example: 10000,
    }),
    response_status: z.number().int().nullable().openapi({
      description:
        "The receiver's status code, `null` when no response was read.",
      example: null,
    }),
    failure_reason: z.string().nullable().openapi({
      description:
        "A sentence saying why no response was read, `null` when one was.",
      example: "Timed out: no complete response within 10 seconds.",
    }),
    response_body: z.string().nullable().openapi({
      description:
        "The first kilobyte of the receiver's response body, `null` when no response was read.",
      example: null,
    }),
    request_headers: z.record(z.string(), z.string()).openapi({
      description:
        "The headers sent, the signature included. The Signing secret is never among them.",
      example: {
        "content-type": "application/json",
        "webhook-id": "evt_2kq8Xb4mT9pW",
        "webhook-timestamp": "1764751262",
        "webhook-signature": "v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=",
      },
    }),
  })
  .openapi("WebhookAttempt");

export const WebhookDeliveryDetailSchema = WebhookDeliverySchema.extend({
  payload: z.record(z.string(), z.unknown()).nullable().openapi({
    description:
      "The body every Attempt sends, in the endpoint's Payload version. It holds Feedback content, Internal notes included, which `webhooks:read` reads without `feedbacks:read`. `null` once deleted with the Feedback, its Reviewer or its Project.",
  }),
  attempts: z.array(WebhookAttemptSchema).openapi({
    description: "Every Attempt, oldest first. Empty before the first one.",
  }),
}).openapi("WebhookDeliveryDetail");

type ApiV2WebhookDeliveryDetail = z.infer<typeof WebhookDeliveryDetailSchema>;

/** The Delivery the reference shows, in a list. */
export const WEBHOOK_DELIVERY_EXAMPLE: ApiV2WebhookDelivery = {
  id: "5b7d9f1a-3c5e-4a7b-9d1f-2e4a6c8e0b2d",
  webhook_endpoint_id: WEBHOOK_ENDPOINT_EXAMPLE.id,
  event: { id: "evt_2kq8Xb4mT9pW", type: "comment.created" },
  status: "failed",
  test: false,
  attempt_count: 1,
  stop_reason: null,
  next_attempt_at: null,
  completed_at: "2026-12-03T08:41:12.000Z",
  created_at: "2026-12-03T08:41:01.000Z",
};

/** The Delivery the reference shows, opened. */
export const WEBHOOK_DELIVERY_DETAIL_EXAMPLE: ApiV2WebhookDeliveryDetail = {
  ...WEBHOOK_DELIVERY_EXAMPLE,
  payload: {
    id: "evt_2kq8Xb4mT9pW",
    type: "comment.created",
    created_at: "2026-12-03T08:41:01.000Z",
    organization: { id: "4a6c8e0b-2d4f-4a6c-8e0b-2d4f6a8c0e2b" },
    project: FEEDBACK_EXAMPLE.project,
    actor: COMMENT_EXAMPLE.author,
    data: { comment: COMMENT_EXAMPLE, feedback: FEEDBACK_EXAMPLE },
    omitted: [],
  },
  attempts: [
    {
      id: "9a1c3e5f-7b9d-4f1a-8c3e-5a7c9e1b3d5f",
      attempted_at: "2026-12-03T08:41:02.000Z",
      manual: false,
      duration_ms: 10000,
      response_status: null,
      failure_reason: "Timed out: no complete response within 10 seconds.",
      response_body: null,
      request_headers: {
        "content-type": "application/json",
        "webhook-id": "evt_2kq8Xb4mT9pW",
        "webhook-timestamp": "1764751262",
        "webhook-signature": "v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=",
      },
    },
  ],
};

type WebhookDeliveryRead = {
  id: string;
  endpointId: string;
  webhookEvent: { publicId: string; type: string };
  status: ApiV2WebhookDelivery["status"];
  isTest: boolean;
  attemptCount: number;
  stopReason: ApiV2WebhookDelivery["stop_reason"];
  nextAttemptAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
};

/** A Delivery in the v2 conventions. */
export function serializeWebhookDelivery(
  delivery: WebhookDeliveryRead,
): ApiV2WebhookDelivery {
  return {
    id: delivery.id,
    webhook_endpoint_id: delivery.endpointId,
    event: {
      id: delivery.webhookEvent.publicId,
      // A stored type outside today's catalogue cannot exist: matching and
      // test events read the catalogue before a Delivery is written.
      type: WebhookEventTypeEnum.parse(delivery.webhookEvent.type),
    },
    status: delivery.status,
    test: delivery.isTest,
    attempt_count: delivery.attemptCount,
    stop_reason: delivery.stopReason,
    next_attempt_at: delivery.nextAttemptAt?.toISOString() ?? null,
    completed_at: delivery.completedAt?.toISOString() ?? null,
    created_at: delivery.createdAt.toISOString(),
  };
}

type WebhookDeliveryDetailRead = Omit<WebhookDeliveryRead, "attemptCount"> & {
  payload: unknown;
  attempts: {
    id: string;
    attemptedAt: Date;
    isManual: boolean;
    durationMs: number | null;
    responseStatus: number | null;
    failureReason: string | null;
    responseBody: string | null;
    requestHeaders: Record<string, string>;
  }[];
};

/** A Delivery opened, with its payload and Attempts, in the v2 conventions. */
export function serializeWebhookDeliveryDetail(
  delivery: WebhookDeliveryDetailRead,
): ApiV2WebhookDeliveryDetail {
  return {
    ...serializeWebhookDelivery({
      ...delivery,
      attemptCount: delivery.attempts.length,
    }),
    payload: (delivery.payload as Record<string, unknown> | null) ?? null,
    attempts: delivery.attempts.map((attempt) => ({
      id: attempt.id,
      attempted_at: attempt.attemptedAt.toISOString(),
      manual: attempt.isManual,
      duration_ms: attempt.durationMs,
      response_status: attempt.responseStatus,
      failure_reason: attempt.failureReason,
      response_body: attempt.responseBody,
      request_headers: attempt.requestHeaders,
    })),
  };
}
