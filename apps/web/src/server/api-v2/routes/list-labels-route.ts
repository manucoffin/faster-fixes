import { z } from "@hono/zod-openapi";

import { listLabelPage } from "@/app/_domains/feedback/_services/list-label-page";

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
import { LABEL_EXAMPLE, LabelSchema } from "./label-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const LABEL_SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListLabelsQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(LABEL_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(LABEL_SORT_FIELDS, "-created_at")),
  })
  .strict();

type ListLabelsQuery = z.infer<typeof ListLabelsQuerySchema>;

const LabelListSchema = listSchema("LabelList", LabelSchema);

export const listLabelsRoute = createApiV2Route({
  method: "get",
  path: "/labels",
  operationId: "listLabels",
  tags: ["Label"],
  summary: "List Labels",
  description:
    "Returns a page of the Organization's Labels, newest first by default. The Organization has one list, shared by its Projects, so the list is the same whatever Projects the token covers. It has no filter: the Organization holds 100 Labels at most, which fit in one page of `limit=100`. Read the next page by sending `next_cursor` as `cursor` with the same `sort`.",
  scopes: ["feedbacks:read"],
  request: { query: ListLabelsQuerySchema },
  responses: {
    200: {
      description: "A page of Labels.",
      content: {
        "application/json": {
          schema: LabelListSchema,
          example: { data: [LABEL_EXAMPLE], next_cursor: null },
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
      description: "The token does not hold `feedbacks:read`.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/** One page of the Organization's Labels, with the cursor of the next one. */
export async function readLabelPage(
  { limit, cursor, sort }: ListLabelsQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the sort it was issued for.
  const scope = { sort };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const { field, direction } = readSort(sort);
  const page = await listLabelPage({
    organizationId: apiToken.organizationId,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    labels: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
