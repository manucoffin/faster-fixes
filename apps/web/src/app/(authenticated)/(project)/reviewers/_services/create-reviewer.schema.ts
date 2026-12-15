import z from "zod";

import { ReviewerEmailSchema } from "./reviewer-email.schema";

export const CreateReviewerSchema = z.object({
  projectId: z.string(),
  name: z.string().trim().min(1, "Name is required"),
  email: ReviewerEmailSchema.optional(),
});

export type CreateReviewerInput = z.infer<typeof CreateReviewerSchema>;
