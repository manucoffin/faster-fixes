import z from "zod";

/**
 * An optional Reviewer address as a form or a caller sends it: an empty
 * string means no address.
 */
export const ReviewerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Enter a valid email address.",
  );
