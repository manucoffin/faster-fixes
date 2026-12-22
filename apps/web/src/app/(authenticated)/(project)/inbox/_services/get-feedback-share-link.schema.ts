import { z } from "zod";

export const GetFeedbackShareLinkSchema = z.object({
  feedbackId: z.string(),
});

export type GetFeedbackShareLinkInput = z.infer<
  typeof GetFeedbackShareLinkSchema
>;
