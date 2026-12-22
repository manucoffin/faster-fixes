import z from "zod";

export const GetAttachmentStorageUsageSchema = z.object({
  organizationId: z.string(),
});

export type GetAttachmentStorageUsageInput = z.infer<
  typeof GetAttachmentStorageUsageSchema
>;
