import { z } from "@hono/zod-openapi";

import { listProjects } from "@/app/_domains/project/_services/list-projects";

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
import { PROJECT_EXAMPLE, ProjectSchema } from "./project-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListProjectsQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(SORT_FIELDS, "-created_at")),
  })
  .strict();

type ListProjectsQuery = z.infer<typeof ListProjectsQuerySchema>;

const ProjectListSchema = listSchema("ProjectList", ProjectSchema);

export const listProjectsRoute = createApiV2Route({
  method: "get",
  path: "/projects",
  operationId: "listProjects",
  tags: ["Project"],
  summary: "List Projects",
  description:
    "Returns a page of the Projects the token covers, newest first by default. Each carries its `id`, which v2 takes, and its `public_id`, which the Embed and v1 take. Read the next page by sending `next_cursor` as `cursor` with the same `sort`.",
  scopes: ["projects:read"],
  request: { query: ListProjectsQuerySchema },
  responses: {
    200: {
      description: "A page of Projects.",
      content: {
        "application/json": {
          schema: ProjectListSchema,
          example: {
            data: [PROJECT_EXAMPLE],
            next_cursor:
              "eyJ2IjoiMjAyNi0wOS0xNFQwODowMDowMC4wMDBaIiwiaWQiOiI5YzFkIn0",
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
      description: "The token does not hold `projects:read`.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/** One page of the covered Projects, with the cursor of the next one. */
export async function readProjectPage(
  { limit, cursor, sort }: ListProjectsQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the sort it was issued for.
  const scope = { sort };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const { field, direction } = readSort(sort);
  const page = await listProjects({
    projectIds: apiToken.projects.map(({ id }) => id),
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    projects: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
