import { z } from "zod";

export const UpdateFeedbackTriageSchema = z.object({
  feedbackId: z.string(),
  // Absent leaves the assignee unchanged; `null` clears it.
  assigneeId: z.string().nullable().optional(),
});

export type UpdateFeedbackTriageInput = z.infer<
  typeof UpdateFeedbackTriageSchema
>;
