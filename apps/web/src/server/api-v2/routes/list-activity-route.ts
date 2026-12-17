import { z } from "@hono/zod-openapi";

import { listActivity } from "@/app/_domains/feedback/_services/list-activity";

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
  ACTIVITY_ENTRY_EXAMPLE,
  ACTIVITY_ENTRY_TYPES,
  ActivityEntrySchema,
} from "./activity-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const ACTIVITY_SORT_FIELDS = ["created_at"] as const;

export const ACTOR_KINDS = [
  "user",
  "reviewer",
  "api",
  "tracker",
  "system",
] as const;

const NOT_FOUND_WHEN_UNCOVERED =
  "Unlike `project` on the other lists, a value the token does not cover answers `404` `not_found`, even beside covered ones: deleted, unknown and of another Organization alike.";

/** An exclusive bound on `created_at`, as a query value. */
function instantParameter(name: string, description: string) {
  return z.iso
    .datetime()
    .optional()
    .openapi({
      param: { name, in: "query" },
      description,
      example: "2026-11-02T00:00:00Z",
    });
}

const ListActivityQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(ACTIVITY_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(ACTIVITY_SORT_FIELDS, "-created_at")),
    feedback: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "feedback", in: "query" },
        description: `One or several Feedback ids, comma-separated: the entries of those Feedback. ${NOT_FOUND_WHEN_UNCOVERED}`,
        example: "11111111-1111-4111-8111-111111111111",
      }),
    project: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "project", in: "query" },
        description: `One or several Project ids, comma-separated. Without it, the list covers every Project the token covers. ${NOT_FOUND_WHEN_UNCOVERED}`,
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    type: commaSeparated(z.enum(ACTIVITY_ENTRY_TYPES))
      .optional()
      .openapi({
        param: { name: "type", in: "query" },
        description: `One or several entry types, comma-separated: ${ACTIVITY_ENTRY_TYPES.map((type) => `\`${type}\``).join(", ")}.`,
        example: "feedback.status_changed",
      }),
    actor: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "actor", in: "query" },
        description: `Who made the change, one or several values comma-separated, mixed freely: a kind of Actor, ${ACTOR_KINDS.map((kind) => `\`${kind}\``).join(", ")}, or the id of a User, a Reviewer or an API token, as \`actor\` gives it. An id that names nobody matches nothing. The assignees and the Comment's author an entry cites are never looked at.`,
        example: "api,tracker",
      }),
    created_after: instantParameter(
      "created_after",
      "An ISO 8601 instant in UTC: the entries made after it, that instant excluded.",
    ),
    created_before: instantParameter(
      "created_before",
      "An ISO 8601 instant in UTC: the entries made before it, that instant excluded.",
    ),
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
    "Returns a page of the Activity entries of every Project the token covers, newest first by default: each change made to a Feedback, with the Actor who made it. Narrow it by Feedback, Project, entry type, Actor or date. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`.",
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
        "A query parameter is unknown or invalid, such as an unknown entry type or a malformed date, or the cursor is invalid (`invalid_cursor`).",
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
    404: {
      description:
        "A `feedback` or a `project` given is outside the Projects the token covers (`not_found`).",
      content: problemContent,
    },
  },
});

function isActorKind(value: string) {
  return (ACTOR_KINDS as readonly string[]).includes(value);
}

/** One page of the Activity the query asks for, with the cursor of the next one. */
export async function readActivityPage(
  {
    limit,
    cursor,
    sort,
    feedback,
    project,
    type,
    actor,
    created_after,
    created_before,
  }: ListActivityQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the filters and the sort it was issued for.
  const scope = {
    sort,
    feedback,
    project,
    type,
    actor,
    created_after,
    created_before,
  };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const page = await listActivity({
    projectIds: apiToken.projects.map(({ id }) => id),
    organizationId: apiToken.organizationId,
    filters: {
      feedbackIds: feedback,
      projectIds: project,
      types: type,
      actors: actor && {
        kinds: ACTOR_KINDS.filter((kind) => actor.includes(kind)),
        ids: actor.filter((value) => !isActorKind(value)),
      },
      createdAfter: created_after ? new Date(created_after) : undefined,
      createdBefore: created_before ? new Date(created_before) : undefined,
    },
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
