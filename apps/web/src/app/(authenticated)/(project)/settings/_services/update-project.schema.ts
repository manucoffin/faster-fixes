import z from "zod";

import { DomainSchema } from "@/app/_domains/project/_services/domain.schema";

export const UpdateProjectSchema = z.object({
  projectId: z.string(),
  name: z.string().trim().min(1, "Name is required"),
  domain: DomainSchema,
  // As written: the Project domain normalises and checks the list, so a
  // refusal comes back on the index of its entry.
  extraOrigins: z.array(z.string()),
  // Sent only when changed: a stored entry an Extra origin no longer covers
  // would otherwise be refused, and removing that Extra origin with it.
  openOrigins: z.array(z.string()).optional(),
  widgetEnabled: z.boolean(),
});

export type UpdateProjectInput = z.infer<typeof UpdateProjectSchema>;
