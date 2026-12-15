import { z } from "zod";

import { COMMENT_BODY_MAX_LENGTH } from "../_helpers/comment-visibility";

// The body and the Attachments: the visibility of a Comment is fixed at
// creation.
export const UpdateCommentSchema = z
  .object({
    commentId: z.string(),
    body: z
      .string()
      .max(COMMENT_BODY_MAX_LENGTH, "A comment is 10,000 characters at most."),
    /**
     * The whole list after the edit: ids kept stay, new ones are attached,
     * those left out are removed for good. Left out, the list stays.
     */
    attachmentIds: z
      .array(z.string())
      // ATTACHMENTS_PER_PARENT, which a schema may not import.
      .max(5, "You can attach up to 5 files.")
      .optional(),
  })
  // A Comment may keep Attachments and no text, never neither.
  .refine(
    ({ body, attachmentIds }) =>
      body.trim().length > 0 || (attachmentIds?.length ?? 0) > 0,
    { message: "Write a comment first.", path: ["body"] },
  );

export type UpdateCommentInput = z.infer<typeof UpdateCommentSchema>;
