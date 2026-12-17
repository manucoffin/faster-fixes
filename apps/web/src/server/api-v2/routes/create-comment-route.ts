import { z } from "@hono/zod-openapi";

import {
  AttachmentNotAttachableError,
  ATTACHMENTS_PER_PARENT,
  COMMENT_BODY_MAX_LENGTH,
} from "@/app/_domains/feedback";
import { createComment } from "@/app/_domains/feedback/_services/create-comment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import {
  COMMENT_EXAMPLE,
  CommentSchema,
  CommentVisibilitySchema,
  FeedbackPathSchema,
} from "./comment-schema";
import { readComment } from "./get-comment-route";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

/** The ids of uploaded Attachments a Comment carries, as a caller sends them. */
export const CommentAttachmentIdsSchema = z
  .array(z.string())
  .max(ATTACHMENTS_PER_PARENT)
  .openapi({
    description: `The ids of Attachments the calling token uploaded and completed, ${ATTACHMENTS_PER_PARENT} at most, each attached once. An id that is unknown or uploaded by another caller answers \`attachment_not_found\` on its pointer, one still uploading \`attachment_not_ready\`, one attached elsewhere \`attachment_already_attached\`; nothing is stored when one fails.`,
    example: ["8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f"],
  });

const CommentCreateSchema = z
  .object({
    body: z.string().max(COMMENT_BODY_MAX_LENGTH).optional().openapi({
      description:
        "Markdown, stored as written, 10,000 characters at most. `@name` is plain text: no one is notified. Required, and not blank, unless `attachments` names at least one Attachment.",
      example: "Fixed in `checkout/save.ts`: the handler awaited nothing.",
    }),
    attachments: CommentAttachmentIdsSchema.default([]),
    // An Internal note unless asked: a faulty script never writes to a client.
    visibility: CommentVisibilitySchema.default("internal").openapi({
      description:
        "`internal` (the default) for an Internal note, `reviewer` for a Reply, which also needs `comments:reply`.",
      example: "internal",
    }),
    notify: z.boolean().default(true).openapi({
      description:
        "`false` keeps a Reply silent: no Reviewer notification ever carries it, and its `notified_at` stays `null`. `true` (the default) lets it reach the Reviewer when the Project emails them. Accepted on an Internal note, where it changes nothing.",
      example: true,
    }),
  })
  .strict()
  .superRefine(({ body, attachments }, ctx) => {
    // The service holds the same rule; here it is pointed at the field.
    if (attachments.length === 0 && (body ?? "").trim().length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Write a body, or attach at least one Attachment.",
        params: { code: body === undefined ? "required" : "blank" },
      });
    }
  })
  .openapi("CommentCreate");

type CommentCreate = z.infer<typeof CommentCreateSchema>;

export const createCommentRoute = createApiV2Route({
  method: "post",
  path: "/feedbacks/{id}/comments",
  operationId: "createComment",
  tags: ["Comments"],
  summary: "Create a Comment",
  description:
    'Adds a Comment under a Feedback, whatever its Status, and never changes that Status. It may carry up to 5 Attachments, uploaded first through `createAttachment` and `completeAttachment` by the same token and named in `attachments`; they are attached with the Comment, and its `body` may then be empty. The Comment is an Internal note unless `visibility` is `reviewer`: a Reply, read by the Feedback\'s Reviewer too, which also needs the `comments:reply` scope. Without it the request answers `403` `insufficient_scope` and nothing is stored. The author is the calling API token, published as `author.type: "api"`. A Reply ends Awaiting reply and, unless `notify` is `false`, is emailed to the Reviewer a few minutes later when the Project sends those emails; `notified_at` says when. A Reply is never refused because the Reviewer cannot be emailed: it is created and keeps `notified_at: null`. Every Comment, Reply or Internal note, publishes the `comment.created` Webhook event at once, whatever `notify` says. A Feedback of a Project the token does not cover answers `404`.',
  scopes: ["comments:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    params: FeedbackPathSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: CommentCreateSchema,
          example: {
            body: "Fixed in `checkout/save.ts`: the handler awaited nothing.",
            visibility: "internal",
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Comment is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`.",
      headers: {
        Location: {
          description: "The URL of the created Comment.",
          schema: {
            type: "string",
            example:
              "/api/v2/feedbacks/11111111-1111-4111-8111-111111111111/comments/6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
          },
        },
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": {
          schema: CommentSchema,
          example: COMMENT_EXAMPLE,
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field, a `body` over 10,000 characters, a blank or missing `body` with no Attachment, an unknown `visibility`, more than 5 `attachments`, or an id of `attachments` that cannot be attached (`attachment_not_found`, `attachment_not_ready`, `attachment_already_attached` on its pointer).",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `comments:write`, or `visibility` is `reviewer` and it does not hold `comments:reply` (`insufficient_scope`).",
      content: problemContent,
    },
    404: {
      description: "No Feedback with this id in a Project the token covers.",
      content: problemContent,
    },
    409: {
      description:
        "A request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: problemContent,
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
  },
});

/**
 * Writes the Comment as the calling token under the covered Feedback
 * `feedbackId` and reads it back.
 */
export async function postComment(
  feedbackId: string,
  { body = "", attachments, visibility, notify }: CommentCreate,
  apiToken: AuthenticatedApiToken,
) {
  // The one scope that lets a token write to someone outside the Organization.
  if (
    visibility === "reviewer" &&
    !hasApiTokenScope(apiToken.scopes, "comments:reply")
  ) {
    throw new ProblemError({
      status: 403,
      code: "insufficient_scope",
      detail:
        "Writing a Reply requires the `comments:reply` scope, which the API token does not hold.",
    });
  }

  const { id } = await createComment({
    feedbackId,
    body,
    visibility,
    notify,
    attachmentIds: attachments,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds: apiToken.projects.map((project) => project.id),
  }).catch(rethrowAttachmentRefusal);

  return readComment(feedbackId, id, apiToken);
}

/**
 * An id of `attachments` that cannot be attached, answered as a field error
 * on its pointer.
 */
export function rethrowAttachmentRefusal(error: unknown): never {
  if (error instanceof AttachmentNotAttachableError) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: [
        {
          pointer: `#/attachments/${error.index}`,
          code: error.reason,
          detail: error.message,
        },
      ],
    });
  }
  throw error;
}

/** Where the created Comment is read, for the `Location` header. */
export function commentLocation(feedbackId: string, commentId: string) {
  return `/api/v2/feedbacks/${feedbackId}/comments/${commentId}`;
}
