import { z } from "zod";

import { FeedbackDueDateSchema } from "../_helpers/feedback-due-date";
import { FeedbackPriorityEnum } from "../_helpers/feedback-priority";

export const UpdateFeedbackTriageSchema = z.object({
  feedbackId: z.string(),
  // Absent leaves the assignee unchanged; `null` clears it.
  assigneeId: z.string().nullable().optional(),
  // Absent leaves the Priority unchanged; `null` removes it.
  priority: FeedbackPriorityEnum.nullable().optional(),
  // `YYYY-MM-DD`, never an instant. Absent leaves it unchanged; `null` removes it.
  dueDate: FeedbackDueDateSchema.nullable().optional(),
  // Label ids, the whole list read as a set: it replaces the former one.
  // Absent leaves the Labels unchanged; `[]` removes them all.
  labelIds: z.array(z.string()).optional(),
  // "No reply needed": ends Awaiting reply. Absent leaves it unchanged.
  awaitingReply: z.literal(false).optional(),
});

export type UpdateFeedbackTriageInput = z.infer<
  typeof UpdateFeedbackTriageSchema
>;
