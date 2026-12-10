import z from "zod";

export const RegenerateReviewerTokenSchema = z.object({
  reviewerId: z.string(),
});

export type RegenerateReviewerTokenInput = z.infer<
  typeof RegenerateReviewerTokenSchema
>;
