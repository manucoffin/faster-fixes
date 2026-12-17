import { z } from "@hono/zod-openapi";

import { listActivity } from "@/app/_domains/feedback/_services/list-activity";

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
import { ACTIVITY_ENTRY_EXAMPLE, ActivityEntrySchema } from "./activity-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const SORT_FIELDS = ["created_at"] as const;

const ListActivityQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(SORT_FIELDS, "-created_at")),
  })
  .strict();

type ListActivityQuery = z.infer<typeof ListActivityQuerySchema>;

const ActivityEntryListSchema = listSchema(
  "ActivityEntryList",
  ActivityEntrySchema,
);

export const listActivityRoute = createApiV2Route({
  method: "get",
  path: "/activity",
  operationId: "listActivity",
  tags: ["Activity"],
  summary: "List the Activity",
  description:
    "Returns a page of the Activity entries of every Project the token covers, newest first by default: each change made to a Feedback, with the Actor who made it. Read the next page by sending `next_cursor` as `cursor` with the same `sort`.",
  scopes: ["feedbacks:read"],
  request: { query: ListActivityQuerySchema },
  responses: {
    200: {
      description: "A page of Activity entries.",
      content: {
        "application/json": {
          schema: ActivityEntryListSchema,
          example: { data: [ACTIVITY_ENTRY_EXAMPLE], next_cursor: null },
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

/** One page of the Activity the query asks for, with the cursor of the next one. */
export async function readActivityPage(
  { limit, cursor, sort }: ListActivityQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the sort it was issued for.
  const scope = { sort };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const page = await listActivity({
    projectIds: apiToken.projects.map(({ id }) => id),
    organizationId: apiToken.organizationId,
    direction: readSort(sort).direction,
    after,
    limit,
  });

  return {
    entries: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
