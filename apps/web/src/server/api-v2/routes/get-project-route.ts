import { z } from "@hono/zod-openapi";

import { getProject } from "@/app/_domains/project/_services/get-project";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { PROJECT_EXAMPLE, ProjectSchema } from "./project-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getProjectRoute = createApiV2Route({
  method: "get",
  path: "/projects/{id}",
  operationId: "getProject",
  tags: ["Project"],
  summary: "Read a Project",
  description:
    "Returns one Project with its settings. The `id` is the one v2 returns, never the `public_id`: to find the `id` of a public ID, list the Projects and match `public_id`. A Project the token does not cover answers `404`.",
  scopes: ["projects:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Project.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Project.",
      content: {
        "application/json": { schema: ProjectSchema, example: PROJECT_EXAMPLE },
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
      description: "The token does not hold `projects:read`.",
      content: problemContent,
    },
    404: {
      description: "No Project with this id among those the token covers.",
      content: problemContent,
    },
  },
});

/** The Project `id`, among the covered Projects only. */
export function readProject(id: string, apiToken: AuthenticatedApiToken) {
  return getProject({
    projectId: id,
    projectIds: apiToken.projects.map((project) => project.id),
  });
}
