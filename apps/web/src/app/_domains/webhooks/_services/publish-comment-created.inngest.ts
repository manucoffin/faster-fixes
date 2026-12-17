import { inngest } from "@/server/inngest";
import {
  buildEvent,
  commentCreatedEvent,
  webhookDeliveryRequestedEvent,
} from "@/server/inngest/events";
import { publishWebhookEvent } from "./publish-webhook-event";

export const publishCommentCreated = inngest.createFunction(
  {
    id: "publish-comment-created-webhook-event",
    // A run out of retries loses its Webhook event, recorded as a failed run:
    // accepted.
    retries: 3,
    triggers: [{ event: commentCreatedEvent }],
  },
  async ({ event, step }) => {
    const { feedbackId, commentId } = event.data;

    // One step: a retried run reuses the stored result and never publishes twice.
    const deliveries = await step.run("publish-webhook-event", () =>
      publishWebhookEvent({
        type: "comment.created",
        feedbackId,
        commentId,
        occurredAt: new Date(event.ts),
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
