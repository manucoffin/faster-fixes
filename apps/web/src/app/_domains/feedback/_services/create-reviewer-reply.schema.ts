import { z } from "zod";

import { COMMENT_BODY_MAX_LENGTH } from "../_helpers/comment-visibility";

/** The body a Reviewer posts from the Feedback page or the Share link page. */
export const CreateReviewerReplySchema = z.object({
  body: z
    .string("Write a comment first.")
    .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most.")
    .refine((body) => body.trim().length > 0, "Write a comment first."),
});
