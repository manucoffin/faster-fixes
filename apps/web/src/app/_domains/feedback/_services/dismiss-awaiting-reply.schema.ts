import { z } from "zod";

export const DismissAwaitingReplySchema = z.object({
  feedbackId: z.string(),
});

export type DismissAwaitingReplyInput = z.infer<
  typeof DismissAwaitingReplySchema
>;
