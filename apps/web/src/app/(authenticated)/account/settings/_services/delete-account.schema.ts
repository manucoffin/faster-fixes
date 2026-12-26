import z from "zod";

export const DeleteAccountSchema = z.object({
  // Left out by a User who has no password.
  password: z
    .string()
    .min(1, "Password is required to confirm deletion")
    .optional(),
});

export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;
