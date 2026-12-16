import { z } from "@hono/zod-openapi";

import { deleteReviewer } from "@/app/_domains/project/_services/delete-reviewer";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteReviewerRoute = createApiV2Route({
  method: "delete",
  path: "/reviewers/{id}",
  operationId: "deleteReviewer",
  tags: ["Reviewer"],
  summary: "Delete a Reviewer",
  description:
    "Deletes a Reviewer for good, with all their Feedback, their Comments and every stored file: Screenshots, Recordings and Attachments. To close a Reviewer's access and keep their Feedback, deactivate them with `updateReviewer` instead. An active Reviewer can be deleted directly. Since Feedback goes with the Reviewer, the token needs `reviewers:write` and `feedbacks:write` together. No Webhook event is published for the deleted Feedback, and Webhook deliveries under way about it stop. Issues already mirrored to a Tracker stay as they are. A second call answers `404`.",
  scopes: { all: ["reviewers:write", "feedbacks:write"] },
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Reviewer.",
        example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
      }),
    }),
  },
  responses: {
    204: {
      description: "The Reviewer, their Feedback and their files are deleted.",
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold both `reviewers:write` and `feedbacks:write` (`insufficient_scope`). Nothing is deleted.",
      content: problemContent,
    },
    404: {
      description: "No Reviewer with this id in the Projects the token covers.",
      content: problemContent,
    },
  },
});

/** Deletes a covered Reviewer with their Feedback, as the token. */
export async function removeReviewer(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  await deleteReviewer(
    {
      reviewerId: id,
      actor: { kind: "api", apiTokenId: apiToken.id },
      projectIds: apiToken.projects.map((project) => project.id),
    },
    { deleteWebhookSnapshots: deleteWebhookEventSnapshots },
  );
}
