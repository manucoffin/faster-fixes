import { z } from "zod";

import {
  CALENDAR_DAY_MESSAGE,
  FEEDBACK_PRIORITIES,
  isCalendarDay,
} from "@/app/_domains/feedback";

const PRIORITY_WORDS = FEEDBACK_PRIORITIES.map((level) => `\`${level}\``).join(
  ", ",
);

const calendarDay = z
  .string()
  .refine(isCalendarDay, { message: CALENDAR_DAY_MESSAGE });

/**
 * The four triage fields as `update_feedback` takes them, with the values of
 * v2: `null` clears the assignee, the Priority and the due date.
 */
export const mcpTriageUpdateInput = {
  assignee: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "The Member `id` to hand the Feedback to, from `list_members`, or `null` to assign it to nobody. Absent leaves it unchanged.",
    ),
  labels: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "The Label `id`s the Feedback carries, from `list_labels`. Replaces the whole list: a Label left out is removed, and `[]` removes them all. Send the current ones too to add one. 10 at most. Absent leaves them unchanged.",
    ),
  priority: z
    .enum(FEEDBACK_PRIORITIES)
    .nullable()
    .optional()
    .describe(
      `The Priority: ${PRIORITY_WORDS}, or \`null\` to remove it. Absent leaves it unchanged.`,
    ),
  due_date: calendarDay
    .nullable()
    .optional()
    .describe(
      "The due date as `YYYY-MM-DD`, a calendar date with no time zone, or `null` to remove it. Absent leaves it unchanged.",
    ),
};

/** The four triage fields an imported item may start with, all optional. */
export const mcpTriageItemInput = {
  assignee: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "The Member `id` the Feedback is assigned to, from `list_members`. Absent, it is assigned to nobody.",
    ),
  labels: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "The Label `id`s the Feedback carries, from `list_labels`. 10 at most. No Label is created.",
    ),
  priority: z
    .enum(FEEDBACK_PRIORITIES)
    .nullable()
    .optional()
    .describe(`The Priority: ${PRIORITY_WORDS}. Absent, it has none.`),
  due_date: calendarDay
    .nullable()
    .optional()
    .describe("The due date as `YYYY-MM-DD`. Absent, it has none."),
};

const labelId = z.string().min(1);
const priorityFilter = z.enum([...FEEDBACK_PRIORITIES, "none"]);

/** The triage filters of `list_feedbacks`, in the values of v2. */
export const mcpTriageFilterInput = {
  assignee: z
    .string()
    .min(1)
    .optional()
    .describe(
      "A Member `id`, from `list_members`: the Feedback assigned to that Member. `none` keeps the Feedback assigned to nobody.",
    ),
  label: z
    .union([labelId, z.array(labelId).min(1)])
    .transform((value) => [...new Set(Array.isArray(value) ? value : [value])])
    .optional()
    .describe(
      "One Label `id` or several, from `list_labels`. A Feedback must carry every Label given.",
    ),
  priority: z
    .union([priorityFilter, z.array(priorityFilter).min(1)])
    .transform((value) => [...new Set(Array.isArray(value) ? value : [value])])
    .optional()
    .describe(
      `One Priority or several, any of: ${PRIORITY_WORDS}, or \`none\` for the Feedback with no Priority.`,
    ),
  due_before: calendarDay
    .optional()
    .describe(
      'A date as `YYYY-MM-DD`: the Feedback due before it, that day excluded. With today\'s date and `status: ["new", "in_progress"]`, it lists the overdue Feedback.',
    ),
  due_after: calendarDay
    .optional()
    .describe(
      "A date as `YYYY-MM-DD`: the Feedback due after it, that day excluded.",
    ),
};
