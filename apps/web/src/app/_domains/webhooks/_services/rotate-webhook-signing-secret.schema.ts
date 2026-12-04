import z from "zod";

export const RotateWebhookSigningSecretSchema = z.object({
  endpointId: z.string(),
});

export type RotateWebhookSigningSecretInput = z.infer<
  typeof RotateWebhookSigningSecretSchema
>;
