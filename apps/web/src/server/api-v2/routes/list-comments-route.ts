import { z } from "@hono/zod-openapi";

import { listComments } from "@/app/_domains/feedback/_services/list-comments";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { API_ATTACHMENT_URL_EXPIRES_IN } from "./attachment-schema";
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
  COMMENT_EXAMPLE,
  CommentSchema,
  CommentVisibilitySchema,
} from "./comment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListCommentsQuerySchema = z
  .object({
    ...paginationQuery,
    // The one list read oldest first by default: a conversation reads down.
    sort: z
      .enum(sortValues(SORT_FIELDS))
      .default("created_at")
      .openapi(sortParameter(SORT_FIELDS, "created_at")),
    visibility: CommentVisibilitySchema.optional().openapi({
      param: { name: "visibility", in: "query" },
      description:
        "`internal` for the Internal notes only, `reviewer` for the Replies only. Without it, the list holds both.",
      example: "reviewer",
    }),
  })
  .strict();

type ListCommentsQuery = z.infer<typeof ListCommentsQuerySchema>;

const CommentListSchema = listSchema("CommentList", CommentSchema);

export const listCommentsRoute = createApiV2Route({
  method: "get",
  path: "/feedbacks/{id}/comments",
  operationId: "listComments",
  tags: ["Comments"],
  summary: "List the Comments of a Feedback",
  description:
    "Returns a page of the conversation of a Feedback, Internal notes and Replies alike, oldest first by default, narrowed by `visibility`. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`. A Feedback of a Project the token does not cover answers `404`.",
  scopes: ["comments:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Feedback.",
        example: "11111111-1111-4111-8111-111111111111",
      }),
    }),
    query: ListCommentsQuerySchema,
  },
  responses: {
    200: {
      description: "A page of Comments.",
      content: {
        "application/json": {
          schema: CommentListSchema,
          example: { data: [COMMENT_EXAMPLE], next_cursor: null },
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
      description: "The token does not hold `comments:read`.",
      content: problemContent,
    },
    404: {
      description: "No Feedback with this id in a Project the token covers.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/**
 * One page of the Comments of the Feedback `feedbackId` the query asks for,
 * with the cursor of the next one.
 */
export async function readCommentPage(
  feedbackId: string,
  { limit, cursor, sort, visibility }: ListCommentsQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the Feedback, the filter and the sort it was
  // issued for.
  const scope = { feedback: feedbackId, sort, visibility };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const { field, direction } = readSort(sort);
  const page = await listComments({
    feedbackId,
    projectIds: apiToken.projects.map(({ id }) => id),
    organizationId: apiToken.organizationId,
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
    visibility,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    comments: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
