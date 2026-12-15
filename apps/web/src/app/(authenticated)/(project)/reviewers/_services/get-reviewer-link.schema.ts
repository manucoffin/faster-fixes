import z from "zod";

export const GetReviewerLinkSchema = z.object({
  reviewerId: z.string(),
});

export type GetReviewerLinkInput = z.infer<typeof GetReviewerLinkSchema>;
