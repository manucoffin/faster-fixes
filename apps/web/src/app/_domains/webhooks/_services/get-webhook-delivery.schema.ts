import z from "zod";

export const GetWebhookDeliverySchema = z.object({
  endpointId: z.string(),
  deliveryId: z.string(),
});

export type GetWebhookDeliveryInput = z.infer<typeof GetWebhookDeliverySchema>;
