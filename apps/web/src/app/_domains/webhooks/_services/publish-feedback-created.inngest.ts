import { findAwaitedFeedback } from "@/app/_domains/integration";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackCreatedEvent,
  webhookDeliveryRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";
import { publishWebhookEvent } from "./publish-webhook-event";

export const publishFeedbackCreated = inngest.createFunction(
  {
    id: "publish-feedback-created-webhook-event",
    // A run out of retries loses its Webhook event, recorded as a failed run:
    // accepted.
    retries: 3,
    concurrency: { key: "event.data.feedbackId", limit: 1 },
    triggers: [{ event: feedbackCreatedEvent }],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;

    const found = await readAwaitableFeedback(feedbackId);
    if (!found) return { skipped: "feedback_not_found" };

    // No early exit for an Organization without endpoints: the endpoints that
    // match are those of the moment the wait ends.
    const feedback = await findAwaitedFeedback({
      event,
      step,
      feedback: found,
      readFeedback: () => readAwaitableFeedback(feedbackId),
    });
    if (!feedback) return { skipped: "feedback_not_found" };

    // One step: a retried run reuses the stored result and never publishes twice.
    const deliveries = await step.run("publish-webhook-event", () =>
      publishWebhookEvent({
        type: "feedback.created",
        feedbackId,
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

// Only what the media wait reads: publication reads the whole Feedback itself.
function readAwaitableFeedback(feedbackId: string) {
  return prisma.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      description: true,
      recordingForm: true,
      recording: { select: { id: true } },
      transcript: { select: { state: true } },
    },
  });
}
