import z from "zod";

export const UpdateProjectReviewerSettingsSchema = z.object({
  projectId: z.string(),
  notifyReviewerOnReply: z.boolean().optional(),
});

export type UpdateProjectReviewerSettingsInput = z.infer<
  typeof UpdateProjectReviewerSettingsSchema
>;
