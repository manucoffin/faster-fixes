import z from "zod";

export const ListProjectSummariesSchema = z.object({
  organizationId: z.string(),
});

export type ListProjectSummariesInput = z.infer<
  typeof ListProjectSummariesSchema
>;
