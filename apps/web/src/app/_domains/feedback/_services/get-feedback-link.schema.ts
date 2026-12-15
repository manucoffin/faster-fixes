import { z } from "zod";

export const GetFeedbackLinkSchema = z.object({
  feedbackId: z.string(),
});

export type GetFeedbackLinkInput = z.infer<typeof GetFeedbackLinkSchema>;
