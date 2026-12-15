import z from "zod";

export const UpdateProjectReviewerSettingsSchema = z.object({
  projectId: z.string(),
  sharedReview: z.boolean().optional(),
  notifyReviewerOnReply: z.boolean().optional(),
  notifyReviewerOnResolved: z.boolean().optional(),
});

export type UpdateProjectReviewerSettingsInput = z.infer<
  typeof UpdateProjectReviewerSettingsSchema
>;
