import { z } from "zod";

export const DeleteAttachmentSchema = z.object({
  attachmentId: z.string(),
});

export type DeleteAttachmentInput = z.infer<typeof DeleteAttachmentSchema>;
