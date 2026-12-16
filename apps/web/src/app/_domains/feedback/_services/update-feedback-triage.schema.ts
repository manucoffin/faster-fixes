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
});

export type UpdateFeedbackTriageInput = z.infer<
  typeof UpdateFeedbackTriageSchema
>;
