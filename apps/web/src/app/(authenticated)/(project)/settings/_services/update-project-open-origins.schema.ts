import z from "zod";

export const UpdateProjectOpenOriginsSchema = z.object({
  projectId: z.string(),
  // As written: the Project domain normalises and checks the list, so a
  // refusal comes back on the index of its entry.
  openOrigins: z.array(z.string()),
});

export type UpdateProjectOpenOriginsInput = z.infer<
  typeof UpdateProjectOpenOriginsSchema
>;
