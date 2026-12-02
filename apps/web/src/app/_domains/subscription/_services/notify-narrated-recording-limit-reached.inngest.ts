import { inngest } from "@/server/inngest";
import { narratedRecordingLimitReachedEvent } from "@/server/inngest/events";

import { sendNarratedRecordingLimitEmail } from "./send-narrated-recording-limit-email";

/**
 * Tells the owners that the Organization reached its count of narrated
 * Recordings, off the upload's path so the Widget never waits on the mailer.
 * The service's notice makes it at most once per window, whatever the number
 * of events.
 */
export const notifyNarratedRecordingLimitReached = inngest.createFunction(
  {
    id: "notify-narrated-recording-limit-reached",
    retries: 3,
    triggers: [{ event: narratedRecordingLimitReachedEvent }],
  },
  async ({ event, step, logger }) => {
    const { organizationId } = event.data;

    const result = await step.run("send-email", () =>
      sendNarratedRecordingLimitEmail({ organizationId }),
    );
    logger.info("Narrated recording limit email", {
      organizationId,
      ...result,
    });

    return { organizationId, ...result };
  },
);
