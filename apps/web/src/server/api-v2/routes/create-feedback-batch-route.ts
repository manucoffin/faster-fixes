import { z } from "@hono/zod-openapi";

import {
  BatchItemAttachmentError,
  BatchItemTriageError,
  FeedbackStatusEnum,
} from "@/app/_domains/feedback";
import { createFeedbackBatch } from "@/app/_domains/feedback/_services/create-feedback-batch";
import { getFeedbackBatch } from "@/app/_domains/feedback/_services/get-feedback-batch";

import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { type ApiCaller, reachedProjectIds } from "../api-caller";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { PlanLimitProblemSchema, ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import { API_ATTACHMENT_URL_EXPIRES_IN } from "./attachment-schema";
import { CommentAttachmentIdsSchema } from "./create-comment-route";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import { FeedbackSchema } from "./feedback-schema";
import {
  FEEDBACK_REPORT_FIELDS,
  FEEDBACK_TRIAGE_FIELDS,
  refineReportDescription,
  toTriageAtCreation,
} from "./feedback-report-fields";
import { rethrowTriageRefusal } from "./triage-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const FEEDBACK_BATCH_MAX_ITEMS = 100;

const FeedbackBatchItemSchema = z
  .object({
    ...FEEDBACK_REPORT_FIELDS,
    // Rebuilt on this zod: the domain's enum lacks the `openapi` extension.
    status: z.enum(FeedbackStatusEnum.options).optional().openapi({
      description: "The Status to import it with. Defaults to `new`.",
      example: "new",
    }),
    created_at: z.iso.datetime().optional().openapi({
      description:
        "ISO 8601. The date the source tool recorded, kept on migration. Defaults to now.",
      example: "2026-10-02T08:15:00.000Z",
    }),
    attachments: CommentAttachmentIdsSchema.optional().openapi({
      description:
        "The ids of Attachments the calling token uploaded and completed, 5 at most, attached to this Feedback in the import. An id may appear once in the whole batch. An id that is unknown or uploaded by another caller answers `attachment_not_found` on its pointer, one still uploading `attachment_not_ready`, one attached elsewhere or named by an earlier item `attachment_already_attached`; nothing is imported when one fails. Needs `feedbacks:write`: a token holding only the legacy `feedbacks:create` that sends the field gets `403`.",
      example: ["8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f"],
    }),
    // Each needs `feedbacks:write`, as `attachments` does.
    ...FEEDBACK_TRIAGE_FIELDS,
  })
  .strict()
  .superRefine(refineReportDescription)
  .openapi("FeedbackBatchItem");

const FeedbackBatchCreateSchema = z
  .object({
    project: z.string().min(1).openapi({
      description: "The id of the Project every item goes into.",
      example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    }),
    reviewer_name: z.string().trim().min(1).max(100).optional().openapi({
      description:
        "The Reviewer the items are attributed to, created when the Project has none of that name. Defaults to `Imported feedback`.",
      example: "Imported from BugHerd",
    }),
    source: z.string().trim().min(1).max(50).optional().openapi({
      description:
        "The tool the items come from, stored in each item's `metadata.source`.",
      example: "bugherd",
    }),
    items: z
      .array(FeedbackBatchItemSchema)
      .min(1)
      .max(FEEDBACK_BATCH_MAX_ITEMS)
      .openapi({
        description: `1 to ${FEEDBACK_BATCH_MAX_ITEMS} Feedback, imported together or not at all.`,
      }),
  })
  .strict()
  .openapi("FeedbackBatchCreate");

type FeedbackBatchCreate = z.infer<typeof FeedbackBatchCreateSchema>;
type FeedbackBatchItem = z.infer<typeof FeedbackBatchItemSchema>;

const FeedbackBatchSchema = z
  .object({
    data: z.array(FeedbackSchema).openapi({
      description: "The created Feedback, in the order of `items`.",
    }),
  })
  .openapi("FeedbackBatch");

export const createFeedbackBatchRoute = createApiV2Route({
  method: "post",
  path: "/feedbacks/batch",
  operationId: "createFeedbackBatch",
  tags: ["Feedback"],
  summary: "Import Feedback",
  description: `Imports 1 to ${FEEDBACK_BATCH_MAX_ITEMS} Feedback into one Project, all or nothing: one invalid item rejects the whole batch, and \`errors\` points at it. Each item may carry up to 5 Attachments, uploaded first through \`createAttachment\` and \`completeAttachment\` by the same token and named in its \`attachments\`; its \`description\` may then be empty. Each item may also start with its triage fields, \`assignee\`, \`labels\`, \`priority\` and \`due_date\`, so a migration keeps the triage done in the former tool; they write no Activity entry beside \`feedback.created\`, and an import creates no Label. Meant for migrating from another tool, an import publishes no Webhook event and opens no issue in a Tracker. A batch that would take the Organization past its Plan's Feedback ceiling is refused whole.`,
  scopes: ["feedbacks:write", "feedbacks:create"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: FeedbackBatchCreateSchema,
          example: {
            project: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
            source: "bugherd",
            items: [
              {
                description: "The save button does nothing.",
                page_url: "https://client.example/settings",
                selector: "#save",
                created_at: "2026-10-02T08:15:00.000Z",
              },
            ],
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The batch is imported. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`.",
      headers: {
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": {
          schema: FeedbackBatchSchema,
          example: { data: [FEEDBACK_EXAMPLE] },
        },
      },
    },
    400: {
      description:
        "The body is invalid, has no item or more than 100, an item has a blank `description` and no Attachment or more than 5 `attachments`, an id of `attachments` cannot be attached (`attachment_not_found`, `attachment_not_ready`, `attachment_already_attached` on its pointer), a `priority` is no Priority, a `due_date` is no calendar date as `YYYY-MM-DD`, or `labels` holds more than 10 distinct ids. Or an `assignee` is no Member of the Organization (`member_not_found`, on a pointer such as `#/items/3/assignee`), or an id of `labels` is no Label of the Organization (`label_not_found`, on a pointer such as `#/items/3/labels/1`). Each faulty item is pointed at in `errors`; nothing is imported.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token holds neither `feedbacks:write` nor `feedbacks:create`, or holds only `feedbacks:create` and an item sends `attachments`, `assignee`, `labels`, `priority` or `due_date` (`insufficient_scope`, and nothing is imported), or the batch would take the Organization past its Plan's Feedback ceiling (`plan_limit_reached`, with `resource`, `limit` and `current`).",
      content: {
        "application/problem+json": { schema: PlanLimitProblemSchema },
      },
    },
    404: {
      description: "No Project with this id among those the token covers.",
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
 * Imports the batch into the covered Project it names and reads the created
 * Feedback back, in the order they were sent.
 */
export async function importFeedbackBatch(
  { project, reviewer_name, source, items }: FeedbackBatchCreate,
  caller: ApiCaller,
) {
  assertItemFieldsWithinScope(items, caller);

  const projectIds = reachedProjectIds(caller);
  const { actor } = caller;

  const result = await createFeedbackBatch({
    projectId: project,
    projectIds,
    organizationId: caller.organizationId,
    ...(actor.kind === "api"
      ? { apiToken: { id: actor.apiTokenId, name: actor.name } }
      : {
          member: { userId: actor.userId, clientName: actor.clientName },
        }),
    reviewerName: reviewer_name,
    source,
    items: items.map((item) => ({
      description: item.description,
      pageUrl: item.page_url,
      status: item.status,
      selector: item.selector,
      clickX: item.click_x,
      clickY: item.click_y,
      browserName: item.browser_name,
      browserVersion: item.browser_version,
      os: item.os,
      viewportWidth: item.viewport_width,
      viewportHeight: item.viewport_height,
      createdAt: item.created_at,
      metadata: item.metadata,
      attachmentIds: item.attachments,
      ...toTriageAtCreation(item),
    })),
  }).catch(rethrowItemRefusal);

  if (result.limitExceeded) {
    const room = Math.max(result.limit - result.current, 0);
    throw new ProblemError({
      status: 403,
      code: "plan_limit_reached",
      detail: `This import would take the Organization past its Plan's ceiling of ${result.limit} Feedback, ${result.current} of which are used. Import ${room} Feedback or fewer, or upgrade the Plan.`,
      extensions: {
        resource: "feedbacks",
        limit: result.limit,
        current: result.current,
      },
    });
  }

  return getFeedbackBatch({
    feedbackIds: result.feedbacks.map(({ id }) => id),
    projectIds,
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
  });
}

/** The fields of an item that only `feedbacks:write` may send. */
const WRITE_ONLY_ITEM_FIELDS = [
  "attachments",
  "assignee",
  "labels",
  "priority",
  "due_date",
] as const satisfies readonly (keyof FeedbackBatchItem)[];

/**
 * Refuses an item field a caller holding only the legacy `feedbacks:create`
 * sends: a legacy scope never gains a right.
 */
function assertItemFieldsWithinScope(
  items: FeedbackBatchItem[],
  caller: ApiCaller,
) {
  if (hasApiTokenScope(caller.scopes, "feedbacks:write")) return;

  const refused = WRITE_ONLY_ITEM_FIELDS.filter((field) =>
    items.some((item) => item[field] !== undefined),
  );
  if (refused.length === 0) return;

  throw new ProblemError({
    status: 403,
    code: "insufficient_scope",
    detail: `Importing Feedback with ${refused.map((field) => `\`${field}\``).join(", ")} requires the \`feedbacks:write\` scope, which the credential does not hold.`,
  });
}

/**
 * An id of one item's `attachments` that cannot be attached, or a triage
 * field of one item that cannot take its value, answered as a field error on
 * its pointer within that item.
 */
function rethrowItemRefusal(error: unknown): never {
  if (error instanceof BatchItemTriageError) {
    rethrowTriageRefusal(error.refusal, `#/items/${error.itemIndex}`);
  }
  if (error instanceof BatchItemAttachmentError) {
    throw new ProblemError({
      status: 400,
      code: "validation_failed",
      detail: "The request is invalid. See `errors` for each faulty field.",
      errors: [
        {
          pointer: `#/items/${error.itemIndex}/attachments/${error.index}`,
          code: error.reason,
          detail: error.message,
        },
      ],
    });
  }
  throw error;
}
