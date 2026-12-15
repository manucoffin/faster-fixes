import z from "zod";

export const GetEmailCeilingBannerSchema = z.object({
  organizationId: z.string(),
});

export type GetEmailCeilingBannerInput = z.infer<
  typeof GetEmailCeilingBannerSchema
>;
