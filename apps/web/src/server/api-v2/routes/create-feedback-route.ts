import { z } from "@hono/zod-openapi";

import {
  FeedbackReviewerInactiveError,
  FeedbackReviewerNotAllowedError,
  isTriageRefusal,
} from "@/app/_domains/feedback";
import { createApiFeedback } from "@/app/_domains/feedback/_services/create-api-feedback";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { PlanLimitProblemSchema, ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import {
  CommentAttachmentIdsSchema,
  rethrowAttachmentRefusal,
} from "./create-comment-route";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import {
  FEEDBACK_REPORT_FIELDS,
  FEEDBACK_TRIAGE_FIELDS,
  refineReportDescription,
  toTriageAtCreation,
} from "./feedback-report-fields";
import { FeedbackSchema } from "./feedback-schema";
import { readFeedback } from "./get-feedback-route";
import { rethrowTriageRefusal } from "./triage-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const FeedbackCreateSchema = z
  .object({
    reviewer: z.string().min(1).openapi({
      description:
        "The id of the Reviewer who gave the report. The Feedback goes into their Project. They must be active and come from the website: a Reviewer created by a Video or an import is refused.",
      example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
    }),
    ...FEEDBACK_REPORT_FIELDS,
    attachments: CommentAttachmentIdsSchema.optional(),
    ...FEEDBACK_TRIAGE_FIELDS,
  })
  .strict()
  .superRefine(refineReportDescription)
  .openapi("FeedbackCreate");

type FeedbackCreate = z.infer<typeof FeedbackCreateSchema>;

export const createFeedbackRoute = createApiV2Route({
  method: "post",
  path: "/feedbacks",
  operationId: "createFeedback",
  tags: ["Feedback"],
  summary: "Create a Feedback",
  description:
    "Records a report that a known Reviewer gave by another way, such as an email or a call, under their name and in their Project. It starts `new`, now, and is handled like one sent from the Widget: Trackers and Notification channels act on it, it has a Feedback link, and its Reviewer reads and answers it in the Widget like their others. It publishes the `feedback.created` Webhook event to Payload version 2 endpoints, naming the token as Actor. It may carry up to 5 Attachments, uploaded first through `createAttachment` and `completeAttachment` by the same token and named in `attachments`; its `description` may then be empty. It may start with its triage fields, `assignee`, `labels`, `priority` and `due_date`, which write no Activity entry beside `feedback.created`. To bring in Feedback from another tool, with their Status and their date, use `createFeedbackBatch`: an import is silent. A creation that would take the Organization past its Plan's Feedback ceiling is refused, and nothing is written.",
  scopes: ["feedbacks:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: FeedbackCreateSchema,
          example: {
            reviewer: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
            description: "The save button does nothing.",
            page_url: "https://client.example/settings",
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Feedback is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`, and creates nothing.",
      headers: {
        Location: {
          description: "The URL of the created Feedback.",
          schema: {
            type: "string",
            example: "/api/v2/feedbacks/11111111-1111-4111-8111-111111111111",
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
          schema: FeedbackSchema,
          example: FEEDBACK_EXAMPLE,
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field such as `status` or `created_at`, a blank `description` with no Attachment, more than 5 `attachments`, or an id of `attachments` that cannot be attached (`attachment_not_found`, `attachment_not_ready`, `attachment_already_attached` on its pointer). A `priority` that is no Priority, a `due_date` that is no calendar date as `YYYY-MM-DD`, or `labels` holding more than 10 distinct ids. A deactivated Reviewer answers `reviewer_inactive` on `reviewer`, one created by a Video or an import `reviewer_not_allowed`; an `assignee` that is no Member of the Organization `member_not_found` on `#/assignee`, an id of `labels` that is no Label of the Organization `label_not_found` on its pointer such as `#/labels/1`. Nothing is written.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `feedbacks:write` (`insufficient_scope`), or the creation would take the Organization past its Plan's Feedback ceiling (`plan_limit_reached`, with `resource`, `limit` and `current`).",
      content: {
        "application/problem+json": { schema: PlanLimitProblemSchema },
      },
    },
    404: {
      description: "No Reviewer with this id in a Project the token covers.",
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
 * Creates the Feedback as the calling token for the covered Reviewer it names
 * and reads it back.
 */
export async function postFeedback(
  {
    reviewer,
    attachments,
    assignee,
    labels,
    priority,
    due_date,
    ...fields
  }: FeedbackCreate,
  apiToken: AuthenticatedApiToken,
) {
  const result = await createApiFeedback({
    reviewerId: reviewer,
    projectIds: apiToken.projects.map(({ id }) => id),
    organizationId: apiToken.organizationId,
    apiToken: { id: apiToken.id, name: apiToken.name },
    description: fields.description,
    pageUrl: fields.page_url,
    selector: fields.selector,
    clickX: fields.click_x,
    clickY: fields.click_y,
    browserName: fields.browser_name,
    browserVersion: fields.browser_version,
    os: fields.os,
    viewportWidth: fields.viewport_width,
    viewportHeight: fields.viewport_height,
    metadata: fields.metadata,
    attachmentIds: attachments,
    ...toTriageAtCreation({ assignee, labels, priority, due_date }),
  }).catch(rethrowCreationRefusal);

  if (result.limitExceeded) {
    throw new ProblemError({
      status: 403,
      code: "plan_limit_reached",
      detail: `The Organization has reached its Plan's ceiling of ${result.limit} Feedback. Upgrade the Plan to create more.`,
      extensions: {
        resource: "feedbacks",
        limit: result.limit,
        current: result.current,
      },
    });
  }

  return readFeedback(result.feedback.id, apiToken);
}

/**
 * The one place the refusals of the creation become a status and a code
 * (ADR-0012): the Reviewer and a triage field on their field, an Attachment
 * or a Label on its pointer.
 */
function rethrowCreationRefusal(error: unknown): never {
  if (
    error instanceof FeedbackReviewerInactiveError ||
    error instanceof FeedbackReviewerNotAllowedError
  ) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: [
        {
          pointer: `#/${error.field}`,
          code: error.reason,
          detail: error.message,
        },
      ],
    });
  }
  if (isTriageRefusal(error)) rethrowTriageRefusal(error);
  return rethrowAttachmentRefusal(error);
}

/** Where the created Feedback is read, for the `Location` header. */
export function feedbackLocation(feedbackId: string) {
  return `/api/v2/feedbacks/${feedbackId}`;
}
