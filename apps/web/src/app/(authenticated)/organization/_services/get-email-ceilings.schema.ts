import z from "zod";

export const GetEmailCeilingsSchema = z.object({
  organizationId: z.string(),
});

export type GetEmailCeilingsInput = z.infer<typeof GetEmailCeilingsSchema>;
