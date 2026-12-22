import { z } from "zod";

/** The file a Reviewer declares before uploading it from a Reviewer page. */
export const CreateReviewerAttachmentSchema = z.object({
  filename: z.string("Name the file."),
  contentType: z.string("Give the file's type."),
  size: z.number("Give the file's size.").int("Give the file's size."),
});

export type CreateReviewerAttachmentInput = z.infer<
  typeof CreateReviewerAttachmentSchema
>;
