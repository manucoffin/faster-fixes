import z from "zod";

export const GetProjectReviewerSettingsSchema = z.object({
  projectId: z.string(),
});

export type GetProjectReviewerSettingsInput = z.infer<
  typeof GetProjectReviewerSettingsSchema
>;
