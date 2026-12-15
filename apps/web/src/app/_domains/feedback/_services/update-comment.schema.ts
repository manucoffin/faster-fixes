import { z } from "zod";

import { COMMENT_BODY_MAX_LENGTH } from "../_helpers/comment-visibility";

// The body only: the visibility of a Comment is fixed at creation.
export const UpdateCommentSchema = z.object({
  commentId: z.string(),
  body: z
    .string()
    .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most.")
    .refine((body) => body.trim().length > 0, "Write a comment first."),
});

export type UpdateCommentInput = z.infer<typeof UpdateCommentSchema>;
