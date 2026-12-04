import z from "zod";

export const EnableWebhookEndpointSchema = z.object({
  endpointId: z.string(),
});

export type EnableWebhookEndpointInput = z.infer<
  typeof EnableWebhookEndpointSchema
>;
