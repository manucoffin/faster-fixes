import z from "zod";

export const GetNotificationPreferencesSchema = z.object({
  organizationId: z.string(),
});

export type GetNotificationPreferencesInput = z.infer<
  typeof GetNotificationPreferencesSchema
>;
