import { z } from "@hono/zod-openapi";

import {
  FEEDBACK_PRIORITIES,
  CALENDAR_DAY_MESSAGE,
  FeedbackStatusEnum,
  isCalendarDay,
} from "@/app/_domains/feedback";
import { updateFeedbackTriage } from "@/app/_domains/feedback/_services/update-feedback-triage";
import { updateFeedbackStatusAsAgent } from "@/app/_domains/integration/_services/update-feedback-status-as-agent";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import {
  type ApiTokenScope,
  hasApiTokenScope,
} from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import { FeedbackSchema } from "./feedback-schema";
import { readFeedback } from "./get-feedback-route";
import { rethrowTriageRefusal } from "./triage-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const FeedbackUpdateSchema = z
  .object({
    // Rebuilt on this zod: the domain's enum lacks the `openapi` extension.
    status: z.enum(FeedbackStatusEnum.options).optional().openapi({
      description:
        "The Status to set. Absent leaves it unchanged; it cannot be cleared.",
      example: "resolved",
    }),
    awaiting_reply: z
      .literal(false, {
        error:
          "Only `false` is accepted: a Reply of the Reviewer starts Awaiting reply.",
      })
      .optional()
      .openapi({
        description:
          "`false` says no reply is needed: it ends Awaiting reply and records the token in the Activity. On a Feedback that is not Awaiting reply it changes nothing. `true` is refused: only a Reply of the Reviewer starts it.",
        example: false,
      }),
    assignee: z.string().nullable().optional().openapi({
      description:
        "The id of the Member to hand the Feedback to, as `listMembers` gives it, or `null` to assign it to nobody. Absent leaves it unchanged.",
      example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f",
    }),
    labels: z
      .array(z.string())
      .optional()
      .openapi({
        description:
          "The ids of the Labels the Feedback carries, as `listLabels` gives them. Replaces the whole list: a Label left out is removed, `[]` removes them all, and `null` is refused. A repeated id counts once; 10 Labels at most. Absent leaves them unchanged.",
        example: ["7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c2e"],
      }),
    priority: z.enum(FEEDBACK_PRIORITIES).nullable().optional().openapi({
      description:
        "The Priority to set, `urgent`, `high`, `medium` or `low`, or `null` to remove it. Absent leaves it unchanged. It never changes the order of the Feedback in its column.",
      example: "high",
    }),
    due_date: z
      .string()
      .refine(isCalendarDay, { message: CALENDAR_DAY_MESSAGE })
      .nullable()
      .optional()
      .openapi({
        format: "date",
        description:
          "The due date to set, as `YYYY-MM-DD`, or `null` to remove it. Absent leaves it unchanged. A calendar date with no time and no time zone; a date in the past is accepted.",
        example: "2026-12-18",
      }),
    notify: z.boolean().optional().openapi({
      description:
        "Only with `status`. `false` keeps this change silent: a Feedback it resolves is not announced to its Reviewer. `true` (the default) lets a resolution reach the Reviewer when the Project emails them. A directive for this request, never returned.",
      example: false,
    }),
  })
  .strict()
  .refine(
    (update) => update.notify === undefined || update.status !== undefined,
    {
      path: ["notify"],
      message: "`notify` is accepted only together with `status`.",
    },
  )
  .openapi("FeedbackUpdate");

type FeedbackUpdate = z.infer<typeof FeedbackUpdateSchema>;

/**
 * The fields a legacy scope may change on this operation (ADR-0038). Any field
 * missing here, including one added to the operation later, needs
 * `feedbacks:write`.
 */
const FIELDS_BY_LEGACY_SCOPE: Partial<
  Record<ApiTokenScope, readonly (keyof FeedbackUpdate)[]>
> = {
  // `notify` can only make a Status change do less.
  "feedbacks:update_status": ["status", "notify"],
};

export const updateFeedbackRoute = createApiV2Route({
  method: "patch",
  path: "/feedbacks/{id}",
  operationId: "updateFeedback",
  tags: ["Feedback"],
  summary: "Update a Feedback",
  description:
    'Changes a Feedback with a JSON Merge Patch and returns it whole: a field absent from the body is left unchanged. `status`, `awaiting_reply`, `assignee`, `labels`, `priority` and `due_date` are the fields that can be changed; `notify: false` beside `status` keeps a resolution from being emailed to the Reviewer. Each change is attributed to the calling API token. Setting the Status the Feedback already has succeeds and notifies no one; a real change syncs the Trackers, notifies the Notification channels and publishes the `feedback.status_changed` Webhook event. `awaiting_reply: false` ends Awaiting reply, the "No reply needed" action. `assignee` hands the Feedback to a Member, or to nobody with `null`; `labels` replaces the whole list of Labels, emptied with `[]`; `priority` sets the Priority, or removes it with `null`; `due_date` sets the due date, or removes it with `null`. None of them notifies the Reviewer or a Notification channel: together they publish one `feedback.updated` Webhook event per request, naming only the fields that changed, and a request that also changes `status` publishes `feedback.status_changed` as well. The whole body is checked before anything is written: one faulty field changes nothing. A field given the value it already has writes no Activity entry and leaves `updated_at` alone. A Status change is never refused because the Reviewer cannot be emailed. A token holding only the legacy `feedbacks:update_status` may change `status`, with `notify`, and nothing else. `application/json` is accepted as well.',
  scopes: ["feedbacks:write", "feedbacks:update_status"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Feedback.",
        example: "11111111-1111-4111-8111-111111111111",
      }),
    }),
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: FeedbackUpdateSchema,
          example: { status: "resolved" },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Feedback, after the change.",
      content: {
        "application/json": {
          schema: FeedbackSchema,
          example: { ...FEEDBACK_EXAMPLE, status: "resolved" },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field, a `status` that is not a v2 Status, `awaiting_reply` other than `false`, a `priority` that is no Priority, a `due_date` that is no calendar date as `YYYY-MM-DD`, `labels` set to `null` or holding more than 10 distinct ids, or `notify` without `status` (`validation_failed`). Or `assignee` is no Member of the Organization (`member_not_found`, on `#/assignee`), or an id of `labels` is no Label of the Organization (`label_not_found`, on its pointer such as `#/labels/1`). Nothing is written.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token holds neither `feedbacks:write` nor `feedbacks:update_status`, or holds only `feedbacks:update_status` and the body changes another field than `status`, such as `assignee`, `labels`, `priority` or `due_date` (`insufficient_scope`).",
      content: problemContent,
    },
    404: {
      description: "No Feedback with this id in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** Refuses a field the token may change only through `feedbacks:write`. */
function assertFieldsWithinScope(
  update: FeedbackUpdate,
  apiToken: AuthenticatedApiToken,
) {
  if (hasApiTokenScope(apiToken.scopes, "feedbacks:write")) return;

  const allowed = new Set<string>(
    Object.entries(FIELDS_BY_LEGACY_SCOPE).flatMap(([scope, fields]) =>
      apiToken.scopes.includes(scope) ? fields : [],
    ),
  );
  // A JSON body cannot carry `undefined`: every key present is a change.
  const refused = Object.keys(update)
    .filter((field) => !allowed.has(field))
    .map((field) => `\`${field}\``);
  if (refused.length === 0) return;

  throw new ProblemError({
    status: 403,
    code: "insufficient_scope",
    detail: `Changing ${refused.join(", ")} requires the \`feedbacks:write\` scope, which the API token does not hold.`,
  });
}

/** Applies the patch to the covered Feedback `id` and reads it back whole. */
export async function patchFeedback(
  id: string,
  update: FeedbackUpdate,
  apiToken: AuthenticatedApiToken,
) {
  assertFieldsWithinScope(update, apiToken);
  const projectIds = apiToken.projects.map((project) => project.id);

  // First: it checks every triage field before writing any, so a faulty one
  // stops the request before the Status changes. The triage fields and "No
  // reply needed" are one write, announced once.
  if (
    update.assignee !== undefined ||
    update.labels !== undefined ||
    update.priority !== undefined ||
    update.due_date !== undefined ||
    update.awaiting_reply === false
  ) {
    await updateFeedbackTriage({
      feedbackId: id,
      assigneeId: update.assignee,
      labelIds: update.labels,
      priority: update.priority,
      dueDate: update.due_date,
      awaitingReply: update.awaiting_reply,
      actor: { kind: "api", apiTokenId: apiToken.id },
      projectIds,
    }).catch(rethrowTriageRefusal);
  }

  if (update.status !== undefined) {
    await updateFeedbackStatusAsAgent({
      feedbackId: id,
      status: update.status,
      coveredProjects: apiToken.projects,
      actor: { kind: "api", apiTokenId: apiToken.id },
      notify: update.notify,
    });
  }

  return readFeedback(id, apiToken);
}
