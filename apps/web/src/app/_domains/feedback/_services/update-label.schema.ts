import { z } from "zod";

import { LabelColorEnum, LabelNameSchema } from "../_helpers/feedback-label";

export const UpdateLabelSchema = z.object({
  labelId: z.string(),
  // Absent leaves it unchanged; neither can be cleared.
  name: LabelNameSchema.optional(),
  color: LabelColorEnum.optional(),
});

export type UpdateLabelInput = z.infer<typeof UpdateLabelSchema>;
