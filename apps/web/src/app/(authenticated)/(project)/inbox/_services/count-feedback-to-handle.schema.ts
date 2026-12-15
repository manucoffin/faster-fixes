import z from "zod";

export const CountFeedbackToHandleSchema = z.object({
  projectId: z.string(),
});

export type CountFeedbackToHandleInput = z.infer<
  typeof CountFeedbackToHandleSchema
>;
