import z from "zod";

export const DisableWebhookEndpointSchema = z.object({
  endpointId: z.string(),
});

export type DisableWebhookEndpointInput = z.infer<
  typeof DisableWebhookEndpointSchema
>;
