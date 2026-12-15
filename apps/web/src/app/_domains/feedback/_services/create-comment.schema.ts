import { z } from "zod";

import {
  COMMENT_BODY_MAX_LENGTH,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";

export const CreateCommentSchema = z.object({
  feedbackId: z.string(),
  body: z
    .string()
    .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most.")
    .refine((body) => body.trim().length > 0, "Write a comment first."),
  visibility: CommentVisibilityEnum,
});

export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;
