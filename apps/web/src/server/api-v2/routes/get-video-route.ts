import { z } from "@hono/zod-openapi";

import { getVideo } from "@/app/_domains/feedback/_services/get-video";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { VIDEO_EXAMPLE, VideoSchema } from "./video-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getVideoRoute = createApiV2Route({
  method: "get",
  path: "/videos/{id}",
  operationId: "getVideo",
  tags: ["Video"],
  summary: "Read a Video.",
  description:
    "Returns one Video with its Project and the count of its open Feedback. List its Feedback with `GET /feedbacks?video={id}`. A Video of a Project the token does not cover, or still uploading, answers `404`.",
  scopes: ["feedbacks:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Video.",
        example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f",
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Video.",
      content: {
        "application/json": { schema: VideoSchema, example: VIDEO_EXAMPLE },
      },
    },
    400: {
      description: "A query parameter is unknown.",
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
      description: "No Video with this id in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** The Video `id`, among the covered Projects only. */
export function readVideo(id: string, apiToken: AuthenticatedApiToken) {
  return getVideo({
    videoId: id,
    projectIds: apiToken.projects.map((project) => project.id),
  });
}
