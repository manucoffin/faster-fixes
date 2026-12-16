import { z } from "@hono/zod-openapi";

import { createReviewer } from "@/app/_domains/project/_services/create-reviewer";
import { getReviewer } from "@/app/_domains/project/_services/get-reviewer";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemSchema, ReviewerEmailTakenProblemSchema } from "../problem";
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

const ReviewerCreateSchema = z
  .object({
    project: z.string().openapi({
      description: "The id of the Project the Reviewer gives Feedback on.",
      example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    }),
    name: z.string().trim().min(1).openapi({
      description:
        "The name the dashboard shows on the Reviewer's Feedback. Not blank.",
      example: "Dana Whitfield",
    }),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .optional()
      .openapi({
        description:
          "The address the Invite email and the Reviewer notifications go to, stored in lower case. Unique among the Reviewers of the Project. Nothing is sent to it unless `send_invite` is `true`.",
        example: "dana@client.com",
      }),
    send_invite: z.boolean().optional().openapi({
      description:
        "`true` sends the Invite email, which carries the Reviewer link, once the Reviewer is created. Needs `email`. Defaults to `false`.",
      example: true,
    }),
  })
  .strict()
  .superRefine(({ email, send_invite }, ctx) => {
    if (send_invite && email === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "An Invite email needs an address: set `email`.",
        params: { code: "required" },
      });
    }
  })
  .openapi("ReviewerCreate");

type ReviewerCreate = z.infer<typeof ReviewerCreateSchema>;

export const createReviewerRoute = createApiV2Route({
  method: "post",
  path: "/reviewers",
  operationId: "createReviewer",
  tags: ["Reviewer"],
  summary: "Create a Reviewer",
  description:
    'Creates a Reviewer of a Project, recorded with `created_via: "api"`, and returns them with their `link`, to hand over through your own channel or by the Invite email. With `send_invite: true` the Invite email leaves with the creation: `invite` says whether it did. A ceiling never undoes the creation: when the Invite email ceiling or the Email ceiling is reached, the Reviewer is created and `invite` is `{ sent: false }` with the ceiling\'s code and when it resets. An address another Reviewer of the Project holds, active or deactivated, answers `409` `reviewer_email_taken` naming that Reviewer, so a script can find or create without a duplicate. A Project the token does not cover answers `404`.',
  scopes: ["reviewers:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: ReviewerCreateSchema,
          example: {
            project: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
            name: "Dana Whitfield",
            email: "dana@client.com",
            send_invite: true,
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Reviewer is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`, and sends no second email.",
      headers: {
        Location: {
          description: "The URL of the created Reviewer.",
          schema: {
            type: "string",
            example: "/api/v2/reviewers/3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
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
        "The body is invalid: an unknown field, a missing `project`, a missing or blank `name`, an `email` that is not an address, or `send_invite: true` without an `email`. Each faulty field is pointed at in `errors`.",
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
      description: "No Project with this id among those the token covers.",
      content: problemContent,
    },
    409: {
      description:
        "Another Reviewer of the Project holds the address (`reviewer_email_taken`, with `reviewer`: their `id`, `name` and whether they are `active`), or a request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: {
        "application/problem+json": {
          schema: ReviewerEmailTakenProblemSchema,
        },
      },
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
  },
});

/**
 * Creates the Reviewer as the token, sends the Invite email when asked, and
 * answers with the Reviewer as a read shows them, plus what the email did.
 */
export async function postReviewer(
  body: ReviewerCreate,
  apiToken: AuthenticatedApiToken,
) {
  const projectIds = apiToken.projects.map((project) => project.id);
  const created = await createReviewer({
    projectId: body.project,
    name: body.name,
    email: body.email,
    sendInvite: body.send_invite,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds,
  }).catch((error: unknown) => rethrowReviewerRefusal(error));

  const reviewer = await getReviewer({ reviewerId: created.id, projectIds });
  return {
    ...reviewerSerializerFor(apiToken)(reviewer),
    invite: serializeReviewerInvite(created.invite),
  };
}

/** Where the created Reviewer is read, for the `Location` header. */
export function reviewerLocation(reviewerId: string) {
  return `/api/v2/reviewers/${reviewerId}`;
}
