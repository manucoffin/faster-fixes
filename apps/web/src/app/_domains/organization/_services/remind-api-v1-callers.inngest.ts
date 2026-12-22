import { inngest } from "@/server/inngest";

import { sendApiV1DeprecationReminders } from "./send-api-v1-deprecation-reminders";

/**
 * Once a day, reminds the Organizations that still call REST API v1 of its
 * end. Daily rather than at each moment, since the last v1 call is recorded
 * from the production day only: an Organization is told the day after its
 * first v1 call. A thin shell: the service decides who is told what.
 */
export const remindApiV1Callers = inngest.createFunction(
  {
    id: "remind-api-v1-callers",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 0 9 * * *" }],
  },
  async ({ step }) =>
    step.run("send-reminders", () => sendApiV1DeprecationReminders()),
);
