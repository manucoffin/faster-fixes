import z from "zod";

/** The page a Reviewer link opens on, as a Member pasted it. */
export const ReviewerLinkUrlSchema = z.object({
  url: z.string().trim().min(1, "Enter a URL."),
});

export type ReviewerLinkUrlInput = z.infer<typeof ReviewerLinkUrlSchema>;

export const GetReviewerLinkSchema = z.object({
  reviewerId: z.string(),
  /** A page to open instead of the Project's domain. */
  url: ReviewerLinkUrlSchema.shape.url.optional(),
});

export type GetReviewerLinkInput = z.infer<typeof GetReviewerLinkSchema>;
