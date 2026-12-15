import { z } from "zod";

export const CreateMemberAttachmentSchema = z.object({
  feedbackId: z.string(),
  filename: z.string(),
  contentType: z.string(),
  size: z.number().int(),
});

export type CreateMemberAttachmentInput = z.infer<
  typeof CreateMemberAttachmentSchema
>;
