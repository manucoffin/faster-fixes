import z from "zod";

export const GetOpenFeedbackPauseSchema = z.object({
  projectId: z.string(),
});

export type GetOpenFeedbackPauseInput = z.infer<
  typeof GetOpenFeedbackPauseSchema
>;
