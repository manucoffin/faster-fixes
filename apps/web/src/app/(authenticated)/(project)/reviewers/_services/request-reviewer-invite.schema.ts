import z from "zod";

export const RequestReviewerInviteSchema = z.object({
  reviewerId: z.string(),
});

export type RequestReviewerInviteInput = z.infer<
  typeof RequestReviewerInviteSchema
>;
