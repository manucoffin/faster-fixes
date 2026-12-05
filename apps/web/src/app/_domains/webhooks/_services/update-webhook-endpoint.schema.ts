import z from "zod";
import { WebhookEndpointFieldsSchema } from "./create-webhook-endpoint.schema";

// `safeExtend` keeps the coverage refinement, which `extend` refuses.
export const UpdateWebhookEndpointSchema =
  WebhookEndpointFieldsSchema.safeExtend({ endpointId: z.string() });

export type UpdateWebhookEndpointInput = z.infer<
  typeof UpdateWebhookEndpointSchema
>;
