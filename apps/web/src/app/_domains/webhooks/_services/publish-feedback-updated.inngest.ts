import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackUpdatedEvent,
  webhookDeliveryRequestedEvent,
} from "@/server/inngest/events";
import { publishWebhookEvent } from "./publish-webhook-event";

export const publishFeedbackUpdated = inngest.createFunction(
  {
    id: "publish-feedback-updated-webhook-event",
    // A run out of retries loses its Webhook event, recorded as a failed run:
    // accepted.
    retries: 3,
    triggers: [{ event: feedbackUpdatedEvent }],
  },
  async ({ event, step }) => {
    const { feedbackId, changedBy, changes } = event.data;

    // One step: a retried run reuses the stored result and never publishes twice.
    const deliveries = await step.run("publish-webhook-event", () =>
      publishWebhookEvent({
        type: "feedback.updated",
        feedbackId,
        occurredAt: new Date(event.ts),
        changedBy,
        changes,
      }),
    );
    if (deliveries.length === 0) return { published: false };

    await step.sendEvent(
      "request-deliveries",
      deliveries.map(({ deliveryId, endpointId }) =>
        buildEvent(webhookDeliveryRequestedEvent, { deliveryId, endpointId }),
      ),
    );

    return { published: true, deliveries };
  },
);
