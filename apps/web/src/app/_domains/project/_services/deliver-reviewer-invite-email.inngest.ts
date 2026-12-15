import { inngest } from "@/server/inngest";
import { reviewerInviteEmailRequestedEvent } from "@/server/inngest/events";

import { sendReviewerInviteEmail } from "./send-reviewer-invite-email";

/**
 * Sends a requested Invite email off the request's path, with retries: the
 * request already recorded it and counted it against both ceilings.
 */
export const deliverReviewerInviteEmail = inngest.createFunction(
  {
    id: "deliver-reviewer-invite-email",
    retries: 3,
    triggers: [{ event: reviewerInviteEmailRequestedEvent }],
  },
  async ({ event, step, logger }) => {
    const { reviewerId, invitedByUserId } = event.data;

    const result = await step.run("send-email", () =>
      sendReviewerInviteEmail({ reviewerId, invitedByUserId }),
    );
    logger.info("Reviewer invite email", { reviewerId, ...result });

    return { reviewerId, ...result };
  },
);
