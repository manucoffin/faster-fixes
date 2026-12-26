import { z } from "zod";

import { COMMENT_BODY_MAX_LENGTH } from "../_helpers/comment-visibility";

/**
 * The Reply a Reviewer posts from the Feedback page or the Share link page:
 * a text, the ids of the Attachments they uploaded, or both. The cap of five
 * is a literal since the lint rule on schema imports refuses attachment-types.
 */
export const CreateReviewerReplySchema = z
  .object({
    body: z
      .string("Write a comment first.")
      .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most.")
      .default(""),
    attachmentIds: z
      .array(z.string(), "Attachments are a list of ids.")
      .max(5, "You can attach up to 5 files.")
      .default([]),
  })
  .refine(
    ({ body, attachmentIds }) =>
      body.trim().length > 0 || attachmentIds.length > 0,
    { message: "Write a comment first.", path: ["body"] },
  );
