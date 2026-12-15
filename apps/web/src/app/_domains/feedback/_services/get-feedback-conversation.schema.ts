import { z } from "zod";

export const GetFeedbackConversationSchema = z.object({
  feedbackId: z.string(),
});

export type GetFeedbackConversationInput = z.infer<
  typeof GetFeedbackConversationSchema
>;
