import z from "zod";

export const GetWebhookEndpointSchema = z.object({
  endpointId: z.string(),
});

export type GetWebhookEndpointInput = z.infer<typeof GetWebhookEndpointSchema>;
