import { z } from "@hono/zod-openapi";

import { updateComment } from "@/app/_domains/feedback/_services/update-comment";
import {
  ATTACHMENTS_PER_PARENT,
  COMMENT_BODY_MAX_LENGTH,
} from "@/app/_domains/feedback";
import { ForbiddenError } from "@/server/errors/domain-errors";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import {
  COMMENT_EXAMPLE,
  CommentPathSchema,
  CommentSchema,
} from "./comment-schema";
import {
  CommentAttachmentIdsSchema,
  rethrowAttachmentRefusal,
} from "./create-comment-route";
import { readComment } from "./get-comment-route";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

// No `visibility`: it is fixed at creation.
const CommentUpdateSchema = z
  .object({
    body: z.string().max(COMMENT_BODY_MAX_LENGTH).optional().openapi({
      description:
        "Markdown, stored as written, 10,000 characters at most. `@name` is plain text: no one is notified. May be empty only when the Comment keeps at least one Attachment.",
      example: "Fixed in `checkout/save.ts`: the handler awaited nothing.",
    }),
    attachments: CommentAttachmentIdsSchema.nullable()
      .optional()
      .openapi({
        description: `The whole list of the Comment's Attachments after the edit, ${ATTACHMENTS_PER_PARENT} at most. Ids already on the Comment stay, ids of Attachments the calling token uploaded and completed are attached, and the Attachments left out are deleted for good, each recorded in the Feedback's Activity. \`null\` or \`[]\` removes them all. A new id that cannot be attached answers \`attachment_not_found\`, \`attachment_not_ready\` or \`attachment_already_attached\` on its pointer, and nothing changes.`,
        example: ["8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f"],
      }),
  })
  .strict()
  .openapi("CommentUpdate");

type CommentUpdate = z.infer<typeof CommentUpdateSchema>;

const EDITED_EXAMPLE = {
  ...COMMENT_EXAMPLE,
  body: "Fixed in `checkout/save.ts` and deployed in 2.4.1.",
  edited_at: "2026-11-04T10:15:40.000Z",
  updated_at: "2026-11-04T10:15:40.000Z",
};

export const updateCommentRoute = createApiV2Route({
  method: "patch",
  path: "/feedbacks/{id}/comments/{comment_id}",
  operationId: "updateComment",
  tags: ["Comments"],
  summary: "Update a Comment",
  description:
    "Changes a Comment with a JSON Merge Patch and returns it whole. `body` and `attachments` can be changed: the visibility is fixed at creation. `attachments` is the whole list after the edit: the Attachments left out are deleted for good and their files freed. The Comment must keep a body or an Attachment. Only the token a Comment was written through may edit it; any other Comment answers `403` `not_comment_author`. The edit sets `edited_at`, keeps no history and publishes no Webhook event. `application/json` is accepted as well.",
  scopes: ["comments:write"],
  request: {
    params: CommentPathSchema,
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: CommentUpdateSchema,
          example: { body: EDITED_EXAMPLE.body },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Comment, after the change.",
      content: {
        "application/json": { schema: CommentSchema, example: EDITED_EXAMPLE },
      },
    },
    400: {
      description:
        "The body is invalid: a field other than `body` and `attachments`, `visibility` included, a `body` over 10,000 characters, an edit leaving neither a body nor an Attachment, more than 5 `attachments`, or an id of `attachments` that cannot be attached (`attachment_not_found`, `attachment_not_ready`, `attachment_already_attached` on its pointer).",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `comments:write` (`insufficient_scope`), or the Comment was not written through this token (`not_comment_author`).",
      content: problemContent,
    },
    404: {
      description:
        "No Comment with this id under this Feedback in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** Applies the patch to the Comment, for the token that wrote it only, and reads it back. */
export async function patchComment(
  feedbackId: string,
  commentId: string,
  { body, attachments }: CommentUpdate,
  apiToken: AuthenticatedApiToken,
) {
  if (body !== undefined || attachments !== undefined) {
    try {
      await updateComment({
        commentId,
        body,
        attachmentIds: attachments === null ? [] : attachments,
        actor: { kind: "api", apiTokenId: apiToken.id },
        projectIds: apiToken.projects.map((project) => project.id),
        feedbackId,
      });
    } catch (error) {
      // For a token, the one refusal the service gives past the lookup.
      if (error instanceof ForbiddenError) {
        throw new ProblemError({
          status: 403,
          code: "not_comment_author",
          detail:
            "This Comment was not written through this API token, which can edit only its own Comments.",
        });
      }
      rethrowAttachmentRefusal(error);
    }
  }

  return readComment(feedbackId, commentId, apiToken);
}
