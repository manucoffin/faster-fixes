import { inngest } from "@/server/inngest";
import { commentCreatedEvent } from "@/server/inngest/events";

import { sendMemberReplyNotification } from "./send-member-reply-notification";

/**
 * The window of the email to Members: 10 minutes after the last Reply of the
 * Reviewer on the Feedback, 30 minutes at most after the first. One window
 * per Feedback serves every recipient, since the same Replies drive them all.
 * The timing lives here and nowhere else.
 */
export const sendMemberReplyNotificationWhenWindowCloses =
  inngest.createFunction(
    {
      id: "send-member-reply-notification",
      retries: 3,
      debounce: {
        key: "event.data.feedbackId",
        period: "10m",
        timeout: "30m",
      },
      triggers: [
        {
          event: commentCreatedEvent,
          if: "event.data.authorKind == 'reviewer'",
        },
      ],
    },
    async ({ event, step, logger }) => {
      const { feedbackId } = event.data;

      const result = await step.run("send-email", () =>
        sendMemberReplyNotification({ feedbackId }),
      );
      logger.info("Member reply notification", { feedbackId, ...result });

      return { feedbackId, ...result };
    },
  );
