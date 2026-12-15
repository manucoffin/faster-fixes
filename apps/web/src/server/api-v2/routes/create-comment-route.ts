import { z } from "@hono/zod-openapi";

import { createComment } from "@/app/_domains/feedback/_services/create-comment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import {
  COMMENT_EXAMPLE,
  CommentBodySchema,
  CommentSchema,
  CommentVisibilitySchema,
  FeedbackPathSchema,
} from "./comment-schema";
import { readComment } from "./get-comment-route";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const CommentCreateSchema = z
  .object({
    body: CommentBodySchema,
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
  .openapi("CommentCreate");

type CommentCreate = z.infer<typeof CommentCreateSchema>;

export const createCommentRoute = createApiV2Route({
  method: "post",
  path: "/feedbacks/{id}/comments",
  operationId: "createComment",
  tags: ["Comments"],
  summary: "Create a Comment",
  description:
    'Adds a Comment under a Feedback, whatever its Status, and never changes that Status. The Comment is an Internal note unless `visibility` is `reviewer`: a Reply, read by the Feedback\'s Reviewer too, which also needs the `comments:reply` scope. Without it the request answers `403` `insufficient_scope` and nothing is stored. The author is the calling API token, published as `author.type: "api"`. A Reply ends Awaiting reply and, unless `notify` is `false`, is emailed to the Reviewer a few minutes later when the Project sends those emails; `notified_at` says when. A Reply is never refused because the Reviewer cannot be emailed: it is created and keeps `notified_at: null`. A Feedback of a Project the token does not cover answers `404`.',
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
        "The body is invalid: an unknown field, a blank `body` or one over 10,000 characters, or an unknown `visibility`.",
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
  { body, visibility, notify }: CommentCreate,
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
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds: apiToken.projects.map((project) => project.id),
  });

  return readComment(feedbackId, id, apiToken);
}

/** Where the created Comment is read, for the `Location` header. */
export function commentLocation(feedbackId: string, commentId: string) {
  return `/api/v2/feedbacks/${feedbackId}/comments/${commentId}`;
}
