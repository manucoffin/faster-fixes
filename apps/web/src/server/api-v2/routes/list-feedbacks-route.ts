import { z } from "@hono/zod-openapi";

import { FeedbackStatusEnum } from "@/app/_domains/feedback";
import {
  CALENDAR_DAY_MESSAGE,
  isCalendarDay,
  readStoredDueDate,
  toStoredDueDate,
} from "@/app/_domains/feedback/_helpers/feedback-due-date";
import {
  FEEDBACK_PRIORITIES,
  toStoredPriority,
} from "@/app/_domains/feedback/_helpers/feedback-priority";
import {
  type FeedbackListPosition,
  listFeedbacks,
} from "@/app/_domains/feedback/_services/list-feedbacks";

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
  "priority",
  "due_date",
] as const;

const PRIORITY_FILTER_VALUES = [...FEEDBACK_PRIORITIES, "none"] as const;

/** A calendar day as a query value. */
function calendarDayParameter(name: string, description: string) {
  return z
    .string()
    .refine(isCalendarDay, { message: CALENDAR_DAY_MESSAGE })
    .optional()
    .openapi({
      param: { name, in: "query" },
      description,
      example: "2026-12-16",
    });
}

const ListFeedbacksQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(FEEDBACK_SORT_FIELDS))
      .default("-created_at")
      .openapi({
        ...sortParameter(FEEDBACK_SORT_FIELDS, "-created_at"),
        description: `${sortParameter(FEEDBACK_SORT_FIELDS, "-created_at").description} \`-priority\` gives the most urgent first, \`due_date\` the closest due date first. Sorted on \`awaiting_reply_since\`, \`priority\` or \`due_date\`, the Feedback with no value come last in both directions.`,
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
    assignee: z
      .string()
      .min(1)
      .optional()
      .openapi({
        param: { name: "assignee", in: "query" },
        description:
          "One Member id, from `listMembers`: the Feedback assigned to that Member. `none` keeps the Feedback assigned to nobody. A Member the Organization does not have matches nothing.",
        example: "4e6a8c0e-2b4d-4f6a-8c0e-1a3c5e7b9d1f",
      }),
    label: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "label", in: "query" },
        description:
          "One or several Label ids, from `listLabels`, comma-separated. Unlike the other filters, the values add up: a Feedback must carry **every** Label given. A Label the Organization does not have matches nothing.",
        example:
          "2c4e6a8c-0e2b-4d6f-8a0c-3e5a7c9e1b3d,6a8c0e2b-4d6f-4a8c-9e1b-5c7e9a1b3d5f",
      }),
    priority: commaSeparated(z.enum(PRIORITY_FILTER_VALUES))
      .optional()
      .openapi({
        param: { name: "priority", in: "query" },
        description: `One or several Priorities, comma-separated, any of: ${PRIORITY_FILTER_VALUES.map((value) => `\`${value}\``).join(", ")}. \`none\` keeps the Feedback with no Priority.`,
        example: "urgent,high",
      }),
    due_before: calendarDayParameter(
      "due_before",
      "A date as `YYYY-MM-DD`: the Feedback due before it, that day excluded. A Feedback with no due date never matches. With today's date and `status=new,in_progress`, it lists the overdue Feedback.",
    ),
    due_after: calendarDayParameter(
      "due_after",
      "A date as `YYYY-MM-DD`: the Feedback due after it, that day excluded. A Feedback with no due date never matches.",
    ),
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
    "Returns a page of the Feedback of every Project the token covers, newest first by default, narrowed by Project, Status, page URL, Video, Reviewer, Awaiting reply, assignee, Labels, Priority or due date. The Markdown list carries no conversation. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`.",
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
        "A query parameter is unknown or invalid, such as an unknown Priority or an impossible date, `video` is combined with `page_url`, or the cursor is invalid (`invalid_cursor`).",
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
  priority: "priority",
  due_date: "dueDate",
} as const;

type FeedbackSortField = (typeof FEEDBACK_SORT_FIELDS)[number];

/**
 * How a cursor carries the sort value of the row it stopped at, per field.
 * Past the last row with a value, the list goes on among the rows with none,
 * encoded as `""`.
 */
const CURSOR_VALUE_SCHEMA: Record<
  FeedbackSortField,
  z.ZodType<FeedbackListPosition["value"], string>
> = {
  created_at: TimestampCursorValueSchema,
  updated_at: TimestampCursorValueSchema,
  awaiting_reply_since: z.union([
    z.literal("").transform(() => null),
    TimestampCursorValueSchema,
  ]),
  priority: z.union([
    z.literal("").transform(() => null),
    z
      .enum(FEEDBACK_PRIORITIES)
      .transform((priority) => toStoredPriority(priority)),
  ]),
  due_date: z.union([
    z.literal("").transform(() => null),
    z
      .string()
      .refine(isCalendarDay)
      .transform((day) => toStoredDueDate(day)),
  ]),
};

/** A sort value as a cursor carries it: no stored number, no time. */
function encodeCursorValue(
  field: FeedbackSortField,
  value: FeedbackListPosition["value"],
) {
  if (value === null) return "";
  if (field === "priority") {
    return (
      FEEDBACK_PRIORITIES.find(
        (priority) => toStoredPriority(priority) === value,
      ) ?? ""
    );
  }
  if (!(value instanceof Date)) return String(value);
  return field === "due_date"
    ? (readStoredDueDate(value) ?? "")
    : value.toISOString();
}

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
    assignee,
    label,
    priority,
    due_before,
    due_after,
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
    assignee,
    label,
    priority,
    due_before,
    due_after,
  };
  const { field, direction } = readSort(sort);
  const after = cursor
    ? readCursor(cursor, scope, CURSOR_VALUE_SCHEMA[field])
    : null;

  const coveredIds = apiToken.projects.map(({ id }) => id);
  const projectIds = project
    ? coveredIds.filter((id) => project.includes(id))
    : coveredIds;

  const page = await listFeedbacks({
    projectIds,
    statuses: status,
    pageUrls: page_url,
    videoIds: video,
    reviewerIds: reviewer,
    awaitingReply:
      awaiting_reply === undefined ? undefined : awaiting_reply === "true",
    assigneeId: assignee === "none" ? null : assignee,
    labelIds: label,
    priorities: priority?.map((value) =>
      value === "none" ? null : toStoredPriority(value),
    ),
    dueBefore: toStoredDueDate(due_before ?? null) ?? undefined,
    dueAfter: toStoredDueDate(due_after ?? null) ?? undefined,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
  });

  return {
    feedbacks: page.items,
    nextCursor: page.next
      ? encodeCursor(
          {
            value: encodeCursorValue(field, page.next.value),
            id: page.next.id,
          },
          scope,
        )
      : null,
  };
}
