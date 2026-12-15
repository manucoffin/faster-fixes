import { z } from "zod";

export const DeleteCommentSchema = z.object({
  commentId: z.string(),
});

export type DeleteCommentInput = z.infer<typeof DeleteCommentSchema>;
