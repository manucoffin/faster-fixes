import z from "zod";

export const UpdateNotificationPreferencesSchema = z.object({
  organizationId: z.string(),
  emailOnReviewerReply: z.boolean(),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof UpdateNotificationPreferencesSchema
>;
