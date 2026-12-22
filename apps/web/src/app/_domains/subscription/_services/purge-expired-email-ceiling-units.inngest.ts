import { inngest } from "@/server/inngest";
import { purgeEmailCeilingUnits } from "./purge-email-ceiling-units";

/**
 * Every day, deletes the Email ceiling units no period counts any more. A thin
 * shell: the purge service decides what goes.
 */
export const purgeExpiredEmailCeilingUnits = inngest.createFunction(
  {
    id: "purge-expired-email-ceiling-units",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 45 3 * * *" }],
  },
  async ({ step }) =>
    step.run("purge-email-ceiling-units", () => purgeEmailCeilingUnits()),
);
