import { z } from "zod";

import { FeedbackPriorityEnum } from "../_helpers/feedback-priority";

export const UpdateFeedbackTriageSchema = z.object({
  feedbackId: z.string(),
  // Absent leaves the assignee unchanged; `null` clears it.
  assigneeId: z.string().nullable().optional(),
  // Absent leaves the Priority unchanged; `null` removes it.
  priority: FeedbackPriorityEnum.nullable().optional(),
});

export type UpdateFeedbackTriageInput = z.infer<
  typeof UpdateFeedbackTriageSchema
>;
