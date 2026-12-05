import type { WebhookRedeliveryRefusal } from "../_types/webhook-redelivery-refusal";

const MESSAGES: Record<WebhookRedeliveryRefusal, string> = {
  deliveryPending:
    "This delivery has not been attempted yet. Its first attempt is on its way.",
  testDelivery:
    "A test delivery cannot be redelivered. Send another test event instead.",
  payloadDeleted:
    "The feedback or project of this event was deleted, so it cannot be redelivered.",
  endpointDisabled:
    "This endpoint is disabled. Enable it to redeliver, or send a test event to check it first.",
};

/**
 * Why a Delivery cannot be redelivered, in one sentence: on the disabled
 * button, and as the refusal of a redelivery from a stale page.
 */
export function getWebhookRedeliveryRefusalMessage(
  reason: WebhookRedeliveryRefusal,
): string {
  return MESSAGES[reason];
}
