import { isInPayloadVersionCatalogue } from "@/app/_domains/webhooks/_helpers/webhook-event-type";
import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";

/** The catalogue of Webhook event types as the screen names them, in order. */
const WEBHOOK_EVENT_TYPE_OPTIONS = [
  { value: "feedback.created", label: "Feedback submitted" },
  { value: "feedback.status_changed", label: "Feedback status changed" },
  { value: "feedback.updated", label: "Feedback updated" },
  { value: "comment.created", label: "Comment posted" },
] as const satisfies readonly { value: WebhookEventType; label: string }[];

export type WebhookEventTypeOption =
  (typeof WEBHOOK_EVENT_TYPE_OPTIONS)[number];

/**
 * The options an endpoint of that Payload version may choose, so a version 1
 * endpoint is never offered a type it cannot receive.
 */
export function getWebhookEventTypeOptions(
  payloadVersion: number,
): WebhookEventTypeOption[] {
  return WEBHOOK_EVENT_TYPE_OPTIONS.filter((option) =>
    isInPayloadVersionCatalogue(payloadVersion, option.value),
  );
}
