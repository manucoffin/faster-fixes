import z from "zod";

export const ExpireWebhookSigningSecretSchema = z.object({
  endpointId: z.string(),
});

export type ExpireWebhookSigningSecretInput = z.infer<
  typeof ExpireWebhookSigningSecretSchema
>;
