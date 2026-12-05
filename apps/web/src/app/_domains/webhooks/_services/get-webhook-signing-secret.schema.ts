import z from "zod";

export const GetWebhookSigningSecretSchema = z.object({
  endpointId: z.string(),
});

export type GetWebhookSigningSecretInput = z.infer<
  typeof GetWebhookSigningSecretSchema
>;
