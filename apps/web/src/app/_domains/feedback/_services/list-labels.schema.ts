import { z } from "zod";

export const ListLabelsSchema = z.object({
  organizationId: z.string(),
});

export type ListLabelsInput = z.infer<typeof ListLabelsSchema>;
