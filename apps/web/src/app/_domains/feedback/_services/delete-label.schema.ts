import { z } from "zod";

export const DeleteLabelSchema = z.object({
  labelId: z.string(),
});

export type DeleteLabelInput = z.infer<typeof DeleteLabelSchema>;
