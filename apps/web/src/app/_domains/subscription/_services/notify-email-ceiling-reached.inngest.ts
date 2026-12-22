import { inngest } from "@/server/inngest";
import { emailCeilingReachedEvent } from "@/server/inngest/events";

import { sendEmailCeilingReachedEmail } from "./send-email-ceiling-reached-email";

/**
 * Tells the `owner` and `admin` Members that the Organization reached its
 * Email ceiling, off the sender's path. The service's notice makes it at most
 * once per period, whatever the number of events.
 */
export const notifyEmailCeilingReached = inngest.createFunction(
  {
    id: "notify-email-ceiling-reached",
    retries: 3,
    triggers: [{ event: emailCeilingReachedEvent }],
  },
  async ({ event, step, logger }) => {
    const { organizationId } = event.data;

    const result = await step.run("send-email", () =>
      sendEmailCeilingReachedEmail({ organizationId }),
    );
    logger.info("Email ceiling reached email", { organizationId, ...result });

    return { organizationId, ...result };
  },
);
