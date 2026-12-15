import z from "zod";

import { ReviewerEmailSchema } from "./reviewer-email.schema";

export const CreateReviewerSchema = z.object({
  projectId: z.string(),
  name: z.string().trim().min(1, "Name is required"),
  email: ReviewerEmailSchema.optional(),
  /** "Send the link by email": the Invite email leaves with the creation. */
  sendInvite: z.boolean().optional(),
});

export type CreateReviewerInput = z.infer<typeof CreateReviewerSchema>;
