import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookRedeliveryRefusal } from "../_types/webhook-redelivery-refusal";

/**
 * Why a Delivery cannot be redelivered now, null when it can. Checked in the
 * order the Attempt service's manual mode checks them, which enforces them
 * again at the click and wins on a stale page.
 */
export function getWebhookRedeliveryRefusal({
  status,
  isTest,
  isPayloadDeleted,
  isEndpointDisabled,
}: {
  status: WebhookDeliveryStatus;
  isTest: boolean;
  isPayloadDeleted: boolean;
  isEndpointDisabled: boolean;
}): WebhookRedeliveryRefusal | null {
  if (isPayloadDeleted) return "payloadDeleted";
  if (isTest) return "testDelivery";
  if (status === "pending") return "deliveryPending";
  if (isEndpointDisabled) return "endpointDisabled";
  return null;
}
