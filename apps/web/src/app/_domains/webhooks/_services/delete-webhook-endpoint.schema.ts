import z from "zod";

export const DeleteWebhookEndpointSchema = z.object({
  endpointId: z.string(),
});

export type DeleteWebhookEndpointInput = z.infer<
  typeof DeleteWebhookEndpointSchema
>;
