import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";

/** The catalogue of Webhook event types as the screen names them, in order. */
export const WEBHOOK_EVENT_TYPE_OPTIONS = [
  { value: "feedback.created", label: "Feedback submitted" },
  { value: "feedback.status_changed", label: "Feedback status changed" },
] as const satisfies readonly { value: WebhookEventType; label: string }[];
