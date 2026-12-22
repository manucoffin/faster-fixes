import z from "zod";

export const ListFeedbackMarkdownSchema = z.object({
  projectId: z.string(),
  feedbackIds: z.array(z.string()).min(1),
});

export type ListFeedbackMarkdownInput = z.infer<
  typeof ListFeedbackMarkdownSchema
>;
