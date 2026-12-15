import z from "zod";

import { ReviewerEmailSchema } from "@/app/_domains/project/_services/reviewer-email.schema";

export const UpdateReviewerEmailSchema = z.object({
  reviewerId: z.string(),
  /** An empty string removes the address. */
  email: ReviewerEmailSchema,
});

export type UpdateReviewerEmailInput = z.infer<
  typeof UpdateReviewerEmailSchema
>;
