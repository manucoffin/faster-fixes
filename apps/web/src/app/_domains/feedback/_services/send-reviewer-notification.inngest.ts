import { inngest } from "@/server/inngest";
import { reviewerNotificationRequestedEvent } from "@/server/inngest/events";

import { sendReviewerNotification } from "./send-reviewer-notification";

/**
 * The window of a Reviewer notification: 10 minutes after the last Reply of
 * the team on the Feedback or its resolution, 30 minutes at most after the
 * first. The timing
 * lives here and nowhere else; the service judges everything else once the
 * window closes.
 */
export const sendReviewerNotificationWhenWindowCloses = inngest.createFunction(
  {
    id: "send-reviewer-notification",
    retries: 3,
    debounce: {
      key: 'event.data.reviewerId + ":" + event.data.feedbackId',
      period: "10m",
      timeout: "30m",
    },
    triggers: [{ event: reviewerNotificationRequestedEvent }],
  },
  async ({ event, step, logger }) => {
    const { feedbackId } = event.data;

    const result = await step.run("send-email", () =>
      sendReviewerNotification({ feedbackId }),
    );
    logger.info("Reviewer notification", { feedbackId, ...result });

    return { feedbackId, ...result };
  },
);
