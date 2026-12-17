import z from "zod";

import { DomainSchema } from "@/app/_domains/project/_services/domain.schema";

export const UpdateProjectSchema = z.object({
  projectId: z.string(),
  name: z.string().trim().min(1, "Name is required"),
  domain: DomainSchema,
  // As written: the Project domain normalises and checks the list, so a
  // refusal comes back on the index of its entry.
  extraOrigins: z.array(z.string()),
  widgetEnabled: z.boolean(),
});

export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
