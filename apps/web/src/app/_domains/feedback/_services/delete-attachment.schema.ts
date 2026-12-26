import { z } from "zod";

export const DeleteAttachmentSchema = z.object({
  attachmentId: z.string(),
});
