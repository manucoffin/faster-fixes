import { z } from "@hono/zod-openapi";

import { getReviewer } from "@/app/_domains/project/_services/get-reviewer";
import { updateReviewer } from "@/app/_domains/project/_services/update-reviewer";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema, ReviewerEmailTakenProblemSchema } from "../problem";
import { rethrowReviewerRefusal } from "./reviewer-refusal";
import {
  REVIEWER_EXAMPLE,
  ReviewerSchema,
  reviewerSerializerFor,
} from "./reviewer-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

// Only `email` can be cleared, so `null` is refused on the two others.
// `project` is not a field of the patch: a Reviewer never moves to another
// Project, and it is refused like any unknown field.
const ReviewerUpdateSchema = z
  .object({
    name: z.string().trim().min(1).optional().openapi({
      description:
        "The name the dashboard shows on the Reviewer's Feedback. Not blank. Refused for a `video` or an `import` Reviewer.",
      example: "Dana Whitfield",
    }),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .nullable()
      .optional()
      .openapi({
        description:
          "The address the Invite email and the Reviewer notifications go to, stored in lower case; `null` removes it. Unique among the Reviewers of the Project. Nothing is sent to it. Refused for a `video` or an `import` Reviewer.",
        example: "dana@client.com",
      }),
    active: z.boolean().optional().openapi({
      description:
        "`false` deactivates the Reviewer: their link and their Feedback links stop working and their Feedback stays. `true` restores them with the same link. Accepted for every Reviewer.",
      example: false,
    }),
  })
  .strict()
  .openapi("ReviewerUpdate");

type ReviewerUpdate = z.infer<typeof ReviewerUpdateSchema>;

export const updateReviewerRoute = createApiV2Route({
  method: "patch",
  path: "/reviewers/{id}",
  operationId: "updateReviewer",
  tags: ["Reviewer"],
  summary: "Update a Reviewer",
  description:
    "Changes a Reviewer with a JSON Merge Patch and returns them whole: a field absent from the body is left unchanged, and an empty body changes nothing. The patch applies as a whole or not at all, so a refused address leaves the name as it was. Nothing is sent, and neither the Reviewer link nor the Feedback links change. The name and the address of a `video` or an `import` Reviewer cannot be changed; `active` can. A Reviewer of a Project the token does not cover answers `404`. `application/json` is accepted as well.",
  scopes: ["reviewers:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Reviewer.",
        example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
      }),
    }),
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: ReviewerUpdateSchema,
          example: { active: false },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Reviewer, after the change.",
      content: {
        "application/json": {
          schema: ReviewerSchema,
          example: {
            ...REVIEWER_EXAMPLE,
            active: false,
            receives_emails: false,
          },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field such as `project`, `null` on `name` or `active`, a blank `name`, or an `email` that is not an address (`validation_failed`). Or `name` or `email` is sent for a `video` or an `import` Reviewer (`reviewer_not_editable`). Each faulty field is pointed at in `errors`.",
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
        "Another Reviewer of the Project holds the address (`reviewer_email_taken`, with `reviewer`: their `id`, `name` and whether they are `active`). No field of the patch is applied.",
      content: {
        "application/problem+json": {
          schema: ReviewerEmailTakenProblemSchema,
        },
      },
    },
  },
});

/**
 * Applies the patch to a covered Reviewer, as the token, and answers with the
 * Reviewer as a read shows them.
 */
export async function patchReviewer(
  id: string,
  body: ReviewerUpdate,
  apiToken: AuthenticatedApiToken,
) {
  const projectIds = apiToken.projects.map((project) => project.id);
  await updateReviewer({
    reviewerId: id,
    name: body.name,
    email: body.email,
    active: body.active,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds,
  }).catch((error: unknown) => rethrowReviewerRefusal(error));

  const reviewer = await getReviewer({ reviewerId: id, projectIds });
  return reviewerSerializerFor(apiToken)(reviewer);
}
