import { inngest } from "@/server/inngest";
import { reviewerEmailConfirmationRequestedEvent } from "@/server/inngest/events";

import { sendReviewerEmailConfirmation } from "./send-reviewer-email-confirmation";

/**
 * Sends a requested confirmation email off the request's path, with retries.
 * The event never holds the address: the service reads it when it runs.
 */
export const deliverReviewerEmailConfirmation = inngest.createFunction(
  {
    id: "deliver-reviewer-email-confirmation",
    retries: 3,
    triggers: [{ event: reviewerEmailConfirmationRequestedEvent }],
  },
  async ({ event, step, logger }) => {
    const { reviewerId, feedbackId } = event.data;

    const result = await step.run("send-email", () =>
      sendReviewerEmailConfirmation({ reviewerId, feedbackId }),
    );
    logger.info("Reviewer email confirmation", { reviewerId, ...result });

    return { reviewerId, ...result };
  },
);
