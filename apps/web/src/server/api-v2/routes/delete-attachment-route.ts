import { CommentWouldBeEmptyError } from "@/app/_domains/feedback";
import { deleteAttachment } from "@/app/_domains/feedback/_services/delete-attachment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import { AttachmentPathSchema } from "./attachment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteAttachmentRoute = createApiV2Route({
  method: "delete",
  path: "/attachments/{id}",
  operationId: "deleteAttachment",
  tags: ["Attachments"],
  summary: "Delete an Attachment",
  description:
    "Removes one Attachment for good and frees its file, giving its space back to Attachment storage. It follows its parent: one of a Comment needs `comments:write`, one of a Feedback `feedbacks:write`, and the Feedback must be in a Project the token covers. An Attachment not attached yet is deleted by the token that uploaded it and by no other. Removing an attached one is recorded in the Feedback's Activity with the token as Actor, naming the file. The last Attachment of a Comment whose body is empty cannot be removed alone: delete the Comment instead. A second call answers `404`.",
  scopes: ["feedbacks:write", "comments:write"],
  request: { params: AttachmentPathSchema },
  responses: {
    204: { description: "The Attachment is deleted." },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token holds neither `feedbacks:write` nor `comments:write` (`insufficient_scope`).",
      content: problemContent,
    },
    404: {
      description:
        "No Attachment with this id that the token may delete: its parent is outside the Projects it covers or needs a write scope it does not hold, or it is not attached and another caller uploaded it.",
      content: problemContent,
    },
    409: {
      description:
        "The Attachment is the last of a Comment whose body is empty (`comment_would_be_empty`): delete the Comment instead. Nothing is deleted.",
      content: problemContent,
    },
  },
});

/** Deletes the Attachment `attachmentId` as the token may delete it. */
export async function removeAttachment(
  attachmentId: string,
  apiToken: AuthenticatedApiToken,
) {
  try {
    await deleteAttachment({
      attachmentId,
      organizationId: apiToken.organizationId,
      actor: { kind: "api", apiTokenId: apiToken.id },
      projectIds: apiToken.projects.map((project) => project.id),
      writes: {
        feedbacks: hasApiTokenScope(apiToken.scopes, "feedbacks:write"),
        comments: hasApiTokenScope(apiToken.scopes, "comments:write"),
      },
    });
  } catch (error) {
    if (error instanceof CommentWouldBeEmptyError) {
      throw new ProblemError({
        status: 409,
        code: "comment_would_be_empty",
        detail: error.message,
      });
    }
    throw error;
  }
}
