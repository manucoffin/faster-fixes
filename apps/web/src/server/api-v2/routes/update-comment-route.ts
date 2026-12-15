import { z } from "@hono/zod-openapi";

import { updateComment } from "@/app/_domains/feedback/_services/update-comment";
import { ForbiddenError } from "@/server/errors/domain-errors";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import {
  COMMENT_EXAMPLE,
  CommentBodySchema,
  CommentPathSchema,
  CommentSchema,
} from "./comment-schema";
import { readComment } from "./get-comment-route";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

// `body` only: the visibility of a Comment is fixed at creation.
const CommentUpdateSchema = z
  .object({ body: CommentBodySchema.optional() })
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
    "Replaces the body of a Comment with a JSON Merge Patch and returns it whole. `body` is the only field that can be changed: the visibility is fixed at creation. Only the token a Comment was written through may edit it; any other Comment answers `403` `not_comment_author`. The edit sets `edited_at` and keeps no history. `application/json` is accepted as well.",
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
        "The body is invalid: a field other than `body`, `visibility` included, or a blank `body` or one over 10,000 characters.",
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
  { body }: CommentUpdate,
  apiToken: AuthenticatedApiToken,
) {
  if (body !== undefined) {
    try {
      await updateComment({
        commentId,
        body,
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
      throw error;
    }
  }

  return readComment(feedbackId, commentId, apiToken);
}
