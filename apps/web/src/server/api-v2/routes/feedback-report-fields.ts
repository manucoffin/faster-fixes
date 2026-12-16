import { z } from "@hono/zod-openapi";

import {
  CALENDAR_DAY_MESSAGE,
  FEEDBACK_PRIORITIES,
  isCalendarDay,
} from "@/app/_domains/feedback";

/**
 * What a report carries, as a created and an imported Feedback both take it:
 * the import adds its own `status`, `created_at` and `attachments`.
 */
export const FEEDBACK_REPORT_FIELDS = {
  description: z.string().trim().openapi({
    description:
      "What the Reviewer reported. Required, and not blank, unless `attachments` names at least one Attachment.",
    example: "The save button does nothing.",
  }),
  page_url: z.url().openapi({
    description: "The page the Feedback is about.",
    example: "https://client.example/settings",
  }),
  selector: z.string().optional().openapi({
    description: "The CSS selector of the element the Feedback points at.",
  }),
  click_x: z.number().optional(),
  click_y: z.number().optional(),
  browser_name: z.string().optional(),
  browser_version: z.string().optional(),
  os: z.string().optional(),
  viewport_width: z.number().int().optional(),
  viewport_height: z.number().int().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().openapi({
    description:
      "Page context, stored as `metadata`. An area Selection is dropped: the API creates an element Selection only.",
  }),
};

/**
 * A blank `description` with no Attachment, pointed at the field. The services
 * hold the same rule.
 */
export function refineReportDescription(
  {
    description,
    attachments = [],
  }: { description: string; attachments?: string[] },
  ctx: z.RefinementCtx,
) {
  if (attachments.length === 0 && description.length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["description"],
      message: "Write a description, or attach at least one Attachment.",
      params: { code: "blank" },
    });
  }
}

/**
 * The triage fields a created or imported Feedback may start with, all
 * optional, with the checks of `updateFeedback`. They write no Activity entry
 * of their own.
 */
export const FEEDBACK_TRIAGE_FIELDS = {
  assignee: z.string().nullable().optional().openapi({
    description:
      "The id of the Member the Feedback is assigned to, as `listMembers` gives it. Absent or `null`, it is assigned to nobody. An id that is no Member of the Organization answers `member_not_found`.",
    example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f",
  }),
  labels: z
    .array(z.string())
    .optional()
    .openapi({
      description:
        "The ids of the Labels the Feedback carries, as `listLabels` gives them. A repeated id counts once; 10 Labels at most. An id that is no Label of the Organization answers `label_not_found` on its pointer. No Label is created.",
      example: ["7a1c3e5f-2b4d-4f6a-8c0e-1d3f5a7b9c2e"],
    }),
  priority: z.enum(FEEDBACK_PRIORITIES).nullable().optional().openapi({
    description:
      "The Priority, `urgent`, `high`, `medium` or `low`. Absent or `null`, it has none.",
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
        "The due date, as `YYYY-MM-DD`: a calendar date with no time and no time zone. A date in the past is accepted. Absent or `null`, it has none.",
      example: "2026-12-18",
    }),
};

type TriageFields = {
  [field in keyof typeof FEEDBACK_TRIAGE_FIELDS]?: z.infer<
    (typeof FEEDBACK_TRIAGE_FIELDS)[field]
  >;
};

/** The triage fields as the feedback domain's creation services take them. */
export function toTriageAtCreation({
  assignee,
  labels,
  priority,
  due_date,
}: TriageFields) {
  return {
    assigneeId: assignee,
    labelIds: labels,
    priority,
    dueDate: due_date,
  };
}
