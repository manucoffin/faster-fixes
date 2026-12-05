import z from "zod";

export const RedeliverWebhookDeliverySchema = z.object({
  endpointId: z.string(),
  deliveryId: z.string(),
});

export type RedeliverWebhookDeliveryInput = z.infer<
  typeof RedeliverWebhookDeliverySchema
>;
