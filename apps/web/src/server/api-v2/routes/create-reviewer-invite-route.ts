import { z } from "@hono/zod-openapi";

import { getReviewer } from "@/app/_domains/project/_services/get-reviewer";
import { requestReviewerInvite } from "@/app/_domains/project/_services/request-reviewer-invite";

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

export const createReviewerInviteRoute = createApiV2Route({
  method: "post",
  path: "/reviewers/{id}/invite",
  operationId: "createReviewerInvite",
  tags: ["Reviewer"],
  summary: "Send the Invite email",
  description:
    "Sends the Reviewer their current link by Invite email, a first time or again for someone who lost it. The same link goes to the same Reviewer at most once per 24 hours; a new link (`createReviewerLink`) lifts that wait. Each refusal has its own code, so a script can react to it. The Organization's Email ceiling never refuses the request: it answers `200` with `invite` `{ sent: false }`, `email_ceiling_reached` and when it resets.",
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
  },
  responses: {
    200: {
      description:
        "The Reviewer, and in `invite` whether the email left. A retry with the same `Idempotency-Key` gets this response back, marked `Idempotent-Replayed: true`, and sends no second email.",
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
        "The Reviewer is a `video` or an `import` one, who has no link (`reviewer_has_no_link`), is deactivated (`reviewer_inactive`), has no address (`reviewer_has_no_email`), or their address used the Stop link (`reviewer_emails_stopped`). Or their link cannot be rebuilt (`reviewer_link_unavailable`): issue a new one with `createReviewerLink` and `send_invite: true`.",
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
    429: {
      description:
        "The same link was sent to this Reviewer less than 24 hours ago (`invite_recently_sent`), or the Organization has sent every Invite email its Plan allows in 24 hours (`invite_email_ceiling_reached`). Retry after `retry_after` seconds, the value of `Retry-After`.",
      content: problemContent,
    },
  },
});

/**
 * Sends the Invite email to a covered Reviewer as the token, and answers with
 * the Reviewer as a read shows them, plus what the email did.
 */
export async function postReviewerInvite(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  const projectIds = apiToken.projects.map((project) => project.id);
  const invite = await requestReviewerInvite({
    reviewerId: id,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds,
  }).catch((error: unknown) => rethrowReviewerRefusal(error));

  const reviewer = await getReviewer({ reviewerId: id, projectIds });
  return {
    ...reviewerSerializerFor(apiToken)(reviewer),
    invite: serializeReviewerInvite(invite),
  };
}
