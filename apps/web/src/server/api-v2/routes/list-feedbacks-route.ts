import { z } from "@hono/zod-openapi";

import { FeedbackStatusEnum } from "@/app/_domains/feedback";
import { listFeedbacks } from "@/app/_domains/feedback/_services/list-feedbacks";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { API_ATTACHMENT_URL_EXPIRES_IN } from "./attachment-schema";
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
import { ProblemError } from "../problem-error";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import {
  FeedbackFormatQuerySchema,
  FeedbackMarkdownSchema,
} from "./feedback-markdown";
import { FeedbackSchema } from "./feedback-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const FEEDBACK_SORT_FIELDS = [
  "created_at",
  "updated_at",
  "awaiting_reply_since",
] as const;

const ListFeedbacksQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(FEEDBACK_SORT_FIELDS))
      .default("-created_at")
      .openapi({
        ...sortParameter(FEEDBACK_SORT_FIELDS, "-created_at"),
        description: `${sortParameter(FEEDBACK_SORT_FIELDS, "-created_at").description} Sorted on \`awaiting_reply_since\`, the Feedback not Awaiting reply come last in both directions.`,
      }),
    project: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "project", in: "query" },
        description:
          "One or several Project ids, comma-separated. Without it, the list covers every Project the token covers; a Project outside them adds nothing.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    status: commaSeparated(z.enum(FeedbackStatusEnum.options))
      .optional()
      .openapi({
        param: { name: "status", in: "query" },
        description: `One or several Statuses, comma-separated: ${FeedbackStatusEnum.options.map((status) => `\`${status}\``).join(", ")}.`,
        example: "new,in_progress",
      }),
    page_url: commaSeparated(z.url())
      .optional()
      .openapi({
        param: { name: "page_url", in: "query" },
        description:
          "One or several page URLs, comma-separated, matched exactly. Cannot be combined with `video`.",
        example: "https://client.example/settings",
      }),
    video: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "video", in: "query" },
        description:
          "One or several Video ids, comma-separated. Cannot be combined with `page_url`.",
        example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f",
      }),
    reviewer: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "reviewer", in: "query" },
        description:
          "One or several Reviewer ids, comma-separated: everything those people reported. A Reviewer outside the Projects the token covers adds nothing.",
        example: "7a3c5e9b-1d2f-4b6a-8c0e-3f5a7b9c1d2e",
      }),
    awaiting_reply: z
      .enum(["true", "false"])
      .optional()
      .openapi({
        param: { name: "awaiting_reply", in: "query" },
        description:
          "`true` keeps the Feedback whose Reviewer awaits a reply, `false` the others.",
        example: "true",
      }),
    format: FeedbackFormatQuerySchema,
  })
  .strict();

export type ListFeedbacksQuery = z.infer<typeof ListFeedbacksQuerySchema>;

const FeedbackListSchema = listSchema("FeedbackList", FeedbackSchema);

export const listFeedbacksRoute = createApiV2Route({
  method: "get",
  path: "/feedbacks",
  operationId: "listFeedbacks",
  tags: ["Feedback"],
  summary: "List Feedback",
  description:
    "Returns a page of the Feedback of every Project the token covers, newest first by default, narrowed by Project, Status, page URL, Video, Reviewer or Awaiting reply. The Markdown list carries no conversation. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`.",
  scopes: ["feedbacks:read"],
  request: { query: ListFeedbacksQuerySchema },
  responses: {
    200: {
      description: "A page of Feedback.",
      content: {
        "application/json": {
          schema: FeedbackListSchema,
          example: {
            data: [FEEDBACK_EXAMPLE],
            next_cursor:
              "eyJ2IjoiMjAyNi0xMS0wNFQwOToxMjozMy4wMDBaIiwiaWQiOiIxMTExIn0",
          },
        },
        "text/markdown": {
          schema: FeedbackMarkdownSchema,
          example:
            "## Feedback 11111111-1111-4111-8111-111111111111\n\n> The save button does nothing.",
        },
      },
    },
    400: {
      description:
        "A query parameter is unknown or invalid, `video` is combined with `page_url`, or the cursor is invalid (`invalid_cursor`).",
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
  awaiting_reply_since: "awaitingReplySince",
} as const;

/**
 * A cursor position on a timestamp, or on no timestamp: past the last Feedback
 * Awaiting reply, the list goes on among the others, encoded as `""`.
 */
const NullableTimestampCursorValueSchema = z.union([
  z.literal("").transform(() => null),
  TimestampCursorValueSchema,
]);

/**
 * One page of the covered Feedback the query asks for, with the cursor of the
 * next one. A `project` outside the coverage narrows to nothing: the list
 * never widens past the token.
 */
export async function readFeedbackPage(
  {
    limit,
    cursor,
    sort,
    project,
    status,
    page_url,
    video,
    reviewer,
    awaiting_reply,
  }: ListFeedbacksQuery,
  apiToken: AuthenticatedApiToken,
) {
  if (video && page_url) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: [
        {
          pointer: "?video",
          code: "conflicting_filter",
          detail: "`video` cannot be combined with `page_url`.",
        },
      ],
    });
  }

  // The cursor is valid only for the filters and the sort it was issued for.
  const scope = {
    sort,
    project,
    status,
    page_url,
    video,
    reviewer,
    awaiting_reply,
  };
  const after = cursor
    ? readCursor(cursor, scope, NullableTimestampCursorValueSchema)
    : null;

  const coveredIds = apiToken.projects.map(({ id }) => id);
  const projectIds = project
    ? coveredIds.filter((id) => project.includes(id))
    : coveredIds;

  const { field, direction } = readSort(sort);
  const page = await listFeedbacks({
    projectIds,
    statuses: status,
    pageUrls: page_url,
    videoIds: video,
    reviewerIds: reviewer,
    awaitingReply:
      awaiting_reply === undefined ? undefined : awaiting_reply === "true",
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
  });

  return {
    feedbacks: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value?.toISOString() ?? "", id: page.next.id },
          scope,
        )
      : null,
  };
}
