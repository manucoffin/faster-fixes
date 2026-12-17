import { z } from "@hono/zod-openapi";

import { listWebhookDeliveryPage } from "@/app/_domains/webhooks/_services/list-webhook-delivery-page";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import {
  commaSeparated,
  encodeCursor,
  listSchema,
  paginationQuery,
  readCursor,
  readSort,
  sortParameter,
  sortValues,
  TimestampCursorValueSchema,
} from "../list-query";
import { ProblemSchema } from "../problem";
import {
  WEBHOOK_DELIVERY_EXAMPLE,
  WEBHOOK_DELIVERY_STATUSES,
  WebhookDeliverySchema,
  serializeWebhookDelivery,
} from "./webhook-delivery-schema";
import { toWebhookManager } from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";
import { WebhookEndpointIdParamsSchema } from "./webhook-signing-secret-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const WEBHOOK_DELIVERY_SORT_FIELDS = ["created_at"] as const;

const ListWebhookDeliveriesQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(WEBHOOK_DELIVERY_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(WEBHOOK_DELIVERY_SORT_FIELDS, "-created_at")),
    status: commaSeparated(z.enum(WEBHOOK_DELIVERY_STATUSES))
      .optional()
      .openapi({
        param: { name: "status", in: "query" },
        description: `One or several statuses, comma-separated: ${WEBHOOK_DELIVERY_STATUSES.map((status) => `\`${status}\``).join(", ")}.`,
        example: "failed,retrying",
      }),
  })
  .strict();

type ListWebhookDeliveriesQuery = z.infer<
  typeof ListWebhookDeliveriesQuerySchema
>;

const WebhookDeliveryListSchema = listSchema(
  "WebhookDeliveryList",
  WebhookDeliverySchema,
);

export const listWebhookDeliveriesRoute = createApiV2Route({
  method: "get",
  path: "/webhook_endpoints/{id}/deliveries",
  operationId: "listWebhookDeliveries",
  tags: ["Webhook endpoints"],
  summary: "List a Webhook endpoint's Deliveries",
  description:
    "Returns a page of the Deliveries of a Webhook endpoint, newest first by default, test events included. Filter by `status` to monitor the failed ones. Deliveries are kept 30 days. It works on every Plan. Read the next page by sending `next_cursor` as `cursor` with the same `status` and `sort`. The token must cover every Project of the Organization.",
  scopes: ["webhooks:read"],
  request: {
    params: WebhookEndpointIdParamsSchema,
    query: ListWebhookDeliveriesQuerySchema,
  },
  responses: {
    200: {
      description: "A page of Deliveries.",
      content: {
        "application/json": {
          schema: WebhookDeliveryListSchema,
          example: { data: [WEBHOOK_DELIVERY_EXAMPLE], next_cursor: null },
        },
      },
    },
    400: {
      description:
        "A query parameter is unknown or invalid, or the cursor is invalid (`invalid_cursor`).",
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
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
  },
});

/** One page of a Webhook endpoint's Deliveries, with the next cursor. */
export async function readWebhookDeliveryPage(
  endpointId: string,
  { limit, cursor, sort, status }: ListWebhookDeliveriesQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the endpoint, filter and sort it was issued for.
  const scope = { endpoint: endpointId, sort, status };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const page = await listWebhookDeliveryPage({
    endpointId,
    statuses: status ?? null,
    direction: readSort(sort).direction,
    after,
    limit,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);

  return {
    data: page.items.map((delivery) =>
      serializeWebhookDelivery({ ...delivery, endpointId: page.endpointId }),
    ),
    next_cursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
