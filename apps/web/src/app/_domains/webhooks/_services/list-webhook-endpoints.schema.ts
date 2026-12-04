import z from "zod";

export const ListWebhookEndpointsSchema = z.object({
  organizationId: z.string(),
});

export type ListWebhookEndpointsInput = z.infer<
  typeof ListWebhookEndpointsSchema
>;
