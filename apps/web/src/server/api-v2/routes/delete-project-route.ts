import { z } from "@hono/zod-openapi";

import { deleteProject } from "@/app/_domains/project/_services/delete-project";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteProjectRoute = createApiV2Route({
  method: "delete",
  path: "/projects/{id}",
  operationId: "deleteProject",
  tags: ["Project"],
  summary: "Delete a Project",
  description:
    "Deletes a Project for good, with its Feedback, Comments, Attachments, Videos, Reviewers and every stored file. No confirmation is asked: the scope and the token's Project coverage are the protection. No Webhook event is published for what goes with the Project, and Webhook deliveries under way about it stop. A token restricted to some Projects may delete those it covers, the last one of its list included: the token then reaches nothing, and never widens to every Project. The same holds for a Webhook endpoint. A second call answers `404`.",
  scopes: ["projects:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Project.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    }),
  },
  responses: {
    204: { description: "The Project and everything it held are deleted." },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `projects:write`.",
      content: problemContent,
    },
    404: {
      description: "No Project with this id among those the token covers.",
      content: problemContent,
    },
  },
});

/** Deletes a covered Project, as the token. */
export async function removeProject(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  await deleteProject(
    {
      projectId: id,
      actor: { kind: "api", apiTokenId: apiToken.id },
      projectIds: apiToken.projects.map((project) => project.id),
    },
    { deleteWebhookSnapshots: deleteWebhookEventSnapshots },
  );
}
