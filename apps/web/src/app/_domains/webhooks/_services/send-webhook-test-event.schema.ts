import z from "zod";
import { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";

export const SendWebhookTestEventSchema = z.object({
  endpointId: z.string(),
  /** Any type of the catalogue, registered on the endpoint or not. */
  type: WebhookEventTypeEnum,
});

export type SendWebhookTestEventInput = z.infer<
  typeof SendWebhookTestEventSchema
>;
