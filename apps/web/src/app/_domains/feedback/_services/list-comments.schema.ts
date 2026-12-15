import { z } from "zod";

export const ListCommentsSchema = z.object({
  feedbackId: z.string(),
});

export type ListCommentsInput = z.infer<typeof ListCommentsSchema>;
