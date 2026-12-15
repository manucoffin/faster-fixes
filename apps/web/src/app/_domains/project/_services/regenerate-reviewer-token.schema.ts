import z from "zod";

export const RegenerateReviewerTokenSchema = z.object({
  reviewerId: z.string(),
  /** "Send the link by email": the new link leaves by Invite email. */
  sendInvite: z.boolean().optional(),
});

export type RegenerateReviewerTokenInput = z.infer<
  typeof RegenerateReviewerTokenSchema
>;
