import { z } from "@hono/zod-openapi";

import { listVideos } from "@/app/_domains/feedback/_services/list-videos";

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
import { VIDEO_EXAMPLE, VideoSchema } from "./video-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const VIDEO_SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListVideosQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(VIDEO_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(VIDEO_SORT_FIELDS, "-created_at")),
    project: commaSeparated(z.string().min(1))
      .optional()
      .openapi({
        param: { name: "project", in: "query" },
        description:
          "One or several Project ids, comma-separated. Without it, the list covers every Project the token covers; a Project outside them adds nothing.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
  })
  .strict();

type ListVideosQuery = z.infer<typeof ListVideosQuerySchema>;

const VideoListSchema = listSchema("VideoList", VideoSchema);

export const listVideosRoute = createApiV2Route({
  method: "get",
  path: "/videos",
  operationId: "listVideos",
  tags: ["Video"],
  summary: "List Videos",
  description:
    "Returns a page of the Videos of every Project the token covers, newest first by default, narrowed by Project. A Video still uploading is not listed. Read the next page by sending `next_cursor` as `cursor` with the same filters and `sort`.",
  scopes: ["feedbacks:read"],
  request: { query: ListVideosQuerySchema },
  responses: {
    200: {
      description: "A page of Videos.",
      content: {
        "application/json": {
          schema: VideoListSchema,
          example: {
            data: [VIDEO_EXAMPLE],
            next_cursor:
              "eyJ2IjoiMjAyNi0xMS0wM1QxNDoyMDowMC4wMDBaIiwiaWQiOiI1YjdkIn0",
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
      description: "The token does not hold `feedbacks:read`.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/**
 * One page of the covered Videos the query asks for, with the cursor of the
 * next one. A `project` outside the coverage narrows to nothing.
 */
export async function readVideoPage(
  { limit, cursor, sort, project }: ListVideosQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the filters and the sort it was issued for.
  const scope = { sort, project };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const coveredIds = apiToken.projects.map(({ id }) => id);
  const projectIds = project
    ? coveredIds.filter((id) => project.includes(id))
    : coveredIds;

  const { field, direction } = readSort(sort);
  const page = await listVideos({
    projectIds,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    videos: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
