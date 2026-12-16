import { z } from "@hono/zod-openapi";

import { getReviewer } from "@/app/_domains/project/_services/get-reviewer";
import { regenerateReviewerToken } from "@/app/_domains/project/_services/regenerate-reviewer-token";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemSchema } from "../problem";
import { rethrowReviewerRefusal } from "./reviewer-refusal";
import {
  REVIEWER_EXAMPLE,
  ReviewerWithInviteSchema,
  reviewerSerializerFor,
  serializeReviewerInvite,
} from "./reviewer-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const ReviewerLinkCreateSchema = z
  .object({
    send_invite: z.boolean().optional().openapi({
      description:
        "`true` sends the new link by Invite email once it is replaced. Defaults to `false`.",
      example: true,
    }),
  })
  .strict()
  .openapi("ReviewerLinkCreate");

type ReviewerLinkCreate = z.infer<typeof ReviewerLinkCreateSchema>;

export const createReviewerLinkRoute = createApiV2Route({
  method: "post",
  path: "/reviewers/{id}/link",
  operationId: "createReviewerLink",
  tags: ["Reviewer"],
  summary: "Issue a new Reviewer link",
  description:
    "Replaces the Reviewer link, for one that leaked. The previous link and every Feedback link of the Reviewer stop working at once; the Reviewer's Feedback stays. Nothing is sent unless `send_invite` is `true`, which sends the new link by Invite email, even within 24 hours of the previous one. An email that could never leave refuses the request before anything is replaced, so the previous link keeps working: a deactivated Reviewer (`reviewer_inactive`), one without an address (`reviewer_has_no_email`), or an address that used the Stop link (`reviewer_emails_stopped`). A ceiling never undoes the new link: when the Invite email ceiling or the Email ceiling is reached, `invite` is `{ sent: false }` with the ceiling's code and when it resets. A deactivated Reviewer can be given a new link without `send_invite`; it works once they are restored.",
  scopes: ["reviewers:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Reviewer.",
        example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
      }),
    }),
    body: {
      required: false,
      content: {
        "application/json": {
          schema: ReviewerLinkCreateSchema,
          example: { send_invite: true },
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "The Reviewer, with the new `link`. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`, and replaces nothing a second time.",
      headers: {
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": {
          schema: ReviewerWithInviteSchema,
          example: {
            ...REVIEWER_EXAMPLE,
            invite: { sent: true, reason: null, resets_at: null },
          },
        },
      },
    },
    400: {
      description:
        "The body has an unknown field (`validation_failed`). Or the Reviewer is a `video` or an `import` one, who has no link (`reviewer_has_no_link`). Or, with `send_invite: true`, the email could never leave: `reviewer_inactive`, `reviewer_has_no_email` or `reviewer_emails_stopped`. The link is not replaced.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `reviewers:write`.",
      content: problemContent,
    },
    404: {
      description: "No Reviewer with this id in the Projects the token covers.",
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
 * Replaces the link of a covered Reviewer as the token, sends it when asked,
 * and answers with the Reviewer as a read shows them, plus what the email did.
 */
export async function postReviewerLink(
  id: string,
  body: ReviewerLinkCreate,
  apiToken: AuthenticatedApiToken,
) {
  const projectIds = apiToken.projects.map((project) => project.id);
  const issued = await regenerateReviewerToken({
    reviewerId: id,
    sendInvite: body.send_invite,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds,
  }).catch((error: unknown) => rethrowReviewerRefusal(error));

  const reviewer = await getReviewer({ reviewerId: id, projectIds });
  return {
    ...reviewerSerializerFor(apiToken)(reviewer),
    invite: serializeReviewerInvite(issued.invite),
  };
}
