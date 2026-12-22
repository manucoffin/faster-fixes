import z from "zod";

import { ReviewerEmailSchema } from "./reviewer-email.schema";

/** Any subset of the fields: each dashboard form sends its own. */
export const UpdateReviewerSchema = z.object({
  reviewerId: z.string(),
  name: z.string().trim().min(1, "Name is required").optional(),
  /** An empty string or `null` removes the address. */
  email: ReviewerEmailSchema.nullable().optional(),
  active: z.boolean().optional(),
});

export type UpdateReviewerInput = z.infer<typeof UpdateReviewerSchema>;
