import { z } from "zod";

export const CreateOpenOriginReviewerSchema = z.object({
  // "  Marie   Curie " and "Marie Curie" are the same name, as on a Video.
  name: z
    .string()
    .transform((name) => name.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, "Enter a name.")
        .max(50, "The name must be 50 characters or fewer."),
    ),
});

export type CreateOpenOriginReviewerInput = z.infer<
  typeof CreateOpenOriginReviewerSchema
>;
