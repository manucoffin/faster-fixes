import z from "zod";
import { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";

export const SendWebhookTestEventSchema = z.object({
  endpointId: z.string(),
  /**
   * A type of the endpoint's Payload version, registered on it or not. The
   * service checks the version.
   */
  type: WebhookEventTypeEnum,
});

export type SendWebhookTestEventInput = z.infer<
  typeof SendWebhookTestEventSchema
>;
