import z from "zod";

export const UpdateProjectExtraOriginsSchema = z.object({
  projectId: z.string(),
  // As written: the Project domain normalises and checks the list, so a
  // refusal comes back on the index of its entry.
  extraOrigins: z.array(z.string()),
});

export type UpdateProjectExtraOriginsInput = z.infer<
  typeof UpdateProjectExtraOriginsSchema
>;
