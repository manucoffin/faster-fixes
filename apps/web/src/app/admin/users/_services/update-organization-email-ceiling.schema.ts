import { z } from "zod";

export const UpdateOrganizationEmailCeilingSchema = z.object({
  organizationId: z.string().min(1),
  // `null` clears the override and gives the Plan's level back.
  override: z.number().int().min(0).max(10_000_000).nullable(),
});

export type UpdateOrganizationEmailCeilingInput = z.infer<
  typeof UpdateOrganizationEmailCeilingSchema
>;

// The admin form's field: empty clears the override.
export const EmailCeilingOverrideFormSchema = z.object({
  override: z
    .string()
    .trim()
    .regex(/^\d{0,8}$/, "Enter a whole number, or leave it empty."),
});

export type EmailCeilingOverrideFormValues = z.input<
  typeof EmailCeilingOverrideFormSchema
>;
