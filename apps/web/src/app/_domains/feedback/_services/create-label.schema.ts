import { z } from "zod";

import { LabelColorEnum, LabelNameSchema } from "../_helpers/feedback-label";

export const CreateLabelSchema = z.object({
  organizationId: z.string(),
  name: LabelNameSchema,
  // Absent takes the colour the Organization uses least.
  color: LabelColorEnum.optional(),
});

export type CreateLabelInput = z.infer<typeof CreateLabelSchema>;
