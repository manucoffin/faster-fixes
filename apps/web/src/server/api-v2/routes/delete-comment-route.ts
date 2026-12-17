import { deleteComment } from "@/app/_domains/feedback/_services/delete-comment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { CommentPathSchema } from "./comment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteCommentRoute = createApiV2Route({
  method: "delete",
  path: "/feedbacks/{id}/comments/{comment_id}",
  operationId: "deleteComment",
  tags: ["Comments"],
  summary: "Delete a Comment",
  description:
    "Removes a Comment for good, whoever wrote it: a token holding `comments:write` may delete any Comment of the Projects it covers, a Reviewer's Reply included. The deletion is recorded in the Feedback's Activity with the token as Actor, naming the Comment's visibility and author, never its text. Deleting the Reviewer's last unanswered Reply ends Awaiting reply. No Webhook event is published. A second call answers `404`.",
  scopes: ["comments:write"],
  request: { params: CommentPathSchema },
  responses: {
    204: { description: "The Comment is deleted." },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `comments:write`.",
      content: problemContent,
    },
    404: {
      description:
        "No Comment with this id under this Feedback in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** Deletes the Comment `commentId` of the covered Feedback `feedbackId`. */
export async function removeComment(
  feedbackId: string,
  commentId: string,
  apiToken: AuthenticatedApiToken,
) {
  await deleteComment({
    commentId,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds: apiToken.projects.map((project) => project.id),
    feedbackId,
  });
}
