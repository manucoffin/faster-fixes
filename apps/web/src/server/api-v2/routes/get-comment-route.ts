import { z } from "@hono/zod-openapi";

import { getComment } from "@/app/_domains/feedback/_services/get-comment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { COMMENT_EXAMPLE, CommentSchema } from "./comment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getCommentRoute = createApiV2Route({
  method: "get",
  path: "/feedbacks/{id}/comments/{comment_id}",
  operationId: "getComment",
  tags: ["Comments"],
  summary: "Read a Comment",
  description:
    "Returns one Comment of a Feedback, an Internal note or a Reply. A Feedback of a Project the token does not cover, or a Comment of another Feedback, answers `404`.",
  scopes: ["comments:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Feedback.",
        example: "11111111-1111-4111-8111-111111111111",
      }),
      comment_id: z.string().openapi({
        param: { name: "comment_id", in: "path" },
        description: "The id of the Comment.",
        example: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Comment.",
      content: {
        "application/json": {
          schema: CommentSchema,
          example: COMMENT_EXAMPLE,
        },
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
      description: "The token does not hold `comments:read`.",
      content: problemContent,
    },
    404: {
      description:
        "No Comment with this id under this Feedback in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** The Comment `commentId` of the Feedback `feedbackId`, among the covered Projects only. */
export function readComment(
  feedbackId: string,
  commentId: string,
  apiToken: AuthenticatedApiToken,
) {
  return getComment({
    feedbackId,
    commentId,
    projectIds: apiToken.projects.map((project) => project.id),
    organizationId: apiToken.organizationId,
  });
}
