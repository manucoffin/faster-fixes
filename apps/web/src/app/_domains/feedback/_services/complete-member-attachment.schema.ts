import { z } from "zod";

export const CompleteMemberAttachmentSchema = z.object({
  attachmentId: z.string(),
});

export type CompleteMemberAttachmentInput = z.infer<
  typeof CompleteMemberAttachmentSchema
>;
