import { z } from "@hono/zod-openapi";

import { getReviewer } from "@/app/_domains/project/_services/get-reviewer";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { REVIEWER_EXAMPLE, ReviewerSchema } from "./reviewer-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getReviewerRoute = createApiV2Route({
  method: "get",
  path: "/reviewers/{id}",
  operationId: "getReviewer",
  tags: ["Reviewer"],
  summary: "Read a Reviewer",
  description:
    "Returns one Reviewer, whatever brought them: the `reviewer.id` of a Feedback always resolves here. `link` is shown only to a token that also holds `reviewers:write`. A Reviewer of a Project the token does not cover answers `404`.",
  scopes: ["reviewers:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Reviewer.",
        example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Reviewer.",
      content: {
        "application/json": {
          schema: ReviewerSchema,
          example: REVIEWER_EXAMPLE,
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
      description: "The token does not hold `reviewers:read`.",
      content: problemContent,
    },
    404: {
      description: "No Reviewer with this id in the Projects the token covers.",
      content: problemContent,
    },
  },
});

/** The Reviewer `id`, among the covered Projects only. */
export function readReviewer(id: string, apiToken: AuthenticatedApiToken) {
  return getReviewer({
    reviewerId: id,
    projectIds: apiToken.projects.map((project) => project.id),
  });
}
