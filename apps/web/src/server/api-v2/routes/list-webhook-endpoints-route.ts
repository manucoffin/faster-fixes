import { z } from "@hono/zod-openapi";

import { listWebhookEndpointPage } from "@/app/_domains/webhooks/_services/list-webhook-endpoint-page";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import {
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
  WEBHOOK_ENDPOINT_EXAMPLE,
  WebhookEndpointSchema,
  toWebhookManager,
} from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const WEBHOOK_ENDPOINT_SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListWebhookEndpointsQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(WEBHOOK_ENDPOINT_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(WEBHOOK_ENDPOINT_SORT_FIELDS, "-created_at")),
  })
  .strict();

type ListWebhookEndpointsQuery = z.infer<
  typeof ListWebhookEndpointsQuerySchema
>;

const WebhookEndpointListSchema = listSchema(
  "WebhookEndpointList",
  WebhookEndpointSchema,
);

export const listWebhookEndpointsRoute = createApiV2Route({
  method: "get",
  path: "/webhook_endpoints",
  operationId: "listWebhookEndpoints",
  tags: ["Webhook endpoints"],
  summary: "List Webhook endpoints",
  description:
    "Returns a page of the Organization's Webhook endpoints, Disabled ones included, newest first by default. It works on every Plan, so an Organization without webhooks can still see and clean up what it has. No Signing secret is ever returned. Read the next page by sending `next_cursor` as `cursor` with the same `sort`.",
  scopes: ["webhooks:read"],
  request: { query: ListWebhookEndpointsQuerySchema },
  responses: {
    200: {
      description: "A page of Webhook endpoints.",
      content: {
        "application/json": {
          schema: WebhookEndpointListSchema,
          example: { data: [WEBHOOK_ENDPOINT_EXAMPLE], next_cursor: null },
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
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/** One page of the Organization's Webhook endpoints, with the next cursor. */
export async function readWebhookEndpointPage(
  { limit, cursor, sort }: ListWebhookEndpointsQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the sort it was issued for.
  const scope = { sort };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const { field, direction } = readSort(sort);
  const page = await listWebhookEndpointPage({
    organizationId: apiToken.organizationId,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);

  return {
    endpoints: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
