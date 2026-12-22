import { z } from "zod";

/**
 * The address a Reviewer types on the "Replies by email" card, trimmed and
 * lower-cased like every Reviewer address.
 */
export const RequestReviewerEmailConfirmationSchema = z.object({
  email: z
    .string("Enter a valid email address.")
    .trim()
    .toLowerCase()
    .max(254, "Enter a valid email address.")
    .pipe(z.email("Enter a valid email address.")),
});

export type RequestReviewerEmailConfirmationInput = z.infer<
  typeof RequestReviewerEmailConfirmationSchema
>;

export type RequestReviewerEmailConfirmationValues = z.input<
  typeof RequestReviewerEmailConfirmationSchema
>;
