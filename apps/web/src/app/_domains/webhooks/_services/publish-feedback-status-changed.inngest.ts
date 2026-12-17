import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackStatusChangedEvent,
  webhookDeliveryRequestedEvent,
} from "@/server/inngest/events";
import { publishWebhookEvent } from "./publish-webhook-event";

export const publishFeedbackStatusChanged = inngest.createFunction(
  {
    id: "publish-feedback-status-changed-webhook-event",
    // A run out of retries loses its Webhook event, recorded as a failed run:
    // accepted.
    retries: 3,
    triggers: [{ event: feedbackStatusChangedEvent }],
  },
  async ({ event, step }) => {
    const { feedbackId, newStatus, previousStatus, actor, origin, changedBy } =
      event.data;

    // A User re-setting the same Status still emits the event (ADR-0007);
    // an event in flight from before `previousStatus` existed has none.
    if (!previousStatus || previousStatus === newStatus) {
      return { skipped: "status_unchanged" };
    }

    // One step: a retried run reuses the stored result and never publishes twice.
    const deliveries = await step.run("publish-webhook-event", () =>
      publishWebhookEvent({
        type: "feedback.status_changed",
        feedbackId,
        occurredAt: new Date(event.ts),
        status: newStatus,
        previousStatus,
        actor,
        origin,
        changedBy,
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
