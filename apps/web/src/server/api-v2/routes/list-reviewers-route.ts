import { z } from "@hono/zod-openapi";

import { listReviewers } from "@/app/_domains/project/_services/list-reviewers";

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
  REVIEWER_EXAMPLE,
  ReviewerCreatedViaSchema,
  ReviewerSchema,
} from "./reviewer-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const REVIEWER_SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListReviewersQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(REVIEWER_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(REVIEWER_SORT_FIELDS, "-created_at")),
    project: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "project", in: "query" },
        description:
          "One or several Project ids, comma-separated. Without it, the list covers every Project the token covers; a Project outside them adds nothing.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    created_via: commaSeparated(ReviewerCreatedViaSchema)
      .optional()
      .openapi({
        param: { name: "created_via", in: "query" },
        description:
          "One or several origins, comma-separated: `member`, `api`, `open_origin`, `video`, `import`.",
        example: "member,api",
      }),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .optional()
      .openapi({
        param: { name: "email", in: "query" },
        description:
          "One address, compared in lower case. It puts the address in the URL, which the access logs of a host may keep.",
        example: "dana@client.com",
      }),
    active: z
      .enum(["true", "false"])
      .optional()
      .openapi({
        param: { name: "active", in: "query" },
        description:
          "`true` for the active Reviewers only, `false` for the deactivated ones only.",
        example: "true",
      }),
  })
  .strict();

type ListReviewersQuery = z.infer<typeof ListReviewersQuerySchema>;

const ReviewerListSchema = listSchema("ReviewerList", ReviewerSchema);

export const listReviewersRoute = createApiV2Route({
  method: "get",
  path: "/reviewers",
  operationId: "listReviewers",
  tags: ["Reviewer"],
  summary: "List Reviewers",
  description:
    "Returns a page of the Reviewers of every Project the token covers, whatever brought them, newest first by default, narrowed by Project, origin, address and state. `link` is shown only to a token that also holds `reviewers:write`. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`.",
  scopes: ["reviewers:read"],
  request: { query: ListReviewersQuerySchema },
  responses: {
    200: {
      description: "A page of Reviewers.",
      content: {
        "application/json": {
          schema: ReviewerListSchema,
          example: {
            data: [REVIEWER_EXAMPLE],
            next_cursor:
              "eyJ2IjoiMjAyNi0xMC0yMFQwOTowMDowMC4wMDBaIiwiaWQiOiIzZTVhIn0",
          },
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
      description: "The token does not hold `reviewers:read`.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/**
 * One page of the covered Reviewers the query asks for, with the cursor of
 * the next one. A `project` outside the coverage narrows to nothing.
 */
export async function readReviewerPage(
  {
    limit,
    cursor,
    sort,
    project,
    created_via,
    email,
    active,
  }: ListReviewersQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the filters and the sort it was issued for.
  const scope = { sort, project, created_via, email, active };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const coveredIds = apiToken.projects.map(({ id }) => id);
  const projectIds = project
    ? coveredIds.filter((id) => project.includes(id))
    : coveredIds;

  const { field, direction } = readSort(sort);
  const page = await listReviewers({
    projectIds,
    filters: {
      createdVia: created_via,
      email,
      isActive: active === undefined ? undefined : active === "true",
    },
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    reviewers: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
