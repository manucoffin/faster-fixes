import z from "zod";

export const GetFeedbackDetailSchema = z.object({
  projectId: z.string(),
  feedbackId: z.string(),
});

export type GetFeedbackDetailInput = z.infer<typeof GetFeedbackDetailSchema>;
