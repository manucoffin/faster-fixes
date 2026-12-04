import z from "zod";

export const ListWebhookDeliveriesSchema = z.object({
  endpointId: z.string(),
  // The last Delivery of the previous page; absent for the first page.
  cursor: z.string().nullish(),
});

export type ListWebhookDeliveriesInput = z.infer<
  typeof ListWebhookDeliveriesSchema
>;
