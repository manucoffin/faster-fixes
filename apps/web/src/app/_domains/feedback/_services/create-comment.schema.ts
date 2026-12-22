import { z } from "zod";

import {
  COMMENT_BODY_MAX_LENGTH,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";

export const CreateCommentSchema = z
  .object({
    feedbackId: z.string(),
    body: z
      .string()
      .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most."),
    visibility: CommentVisibilityEnum,
    /** Ready, unattached Attachments the writer uploaded. */
    attachmentIds: z
      .array(z.string())
      // ATTACHMENTS_PER_PARENT, which a schema may not import.
      .max(5, "You can attach up to 5 files.")
      .optional(),
  })
  // A Comment may carry Attachments and no text, never neither.
  .refine(
    ({ body, attachmentIds }) =>
      body.trim().length > 0 || (attachmentIds?.length ?? 0) > 0,
    { message: "Write a comment first.", path: ["body"] },
  );

export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;
