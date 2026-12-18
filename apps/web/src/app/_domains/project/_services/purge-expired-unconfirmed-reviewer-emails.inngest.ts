import { inngest } from "@/server/inngest";
import { purgeUnconfirmedReviewerEmails } from "./purge-unconfirmed-reviewer-emails";

/**
 * Every hour, erases the addresses awaiting confirmation past their 7 days. A
 * thin shell: the purge service decides what goes.
 */
export const purgeExpiredUnconfirmedReviewerEmails = inngest.createFunction(
  {
    id: "purge-expired-unconfirmed-reviewer-emails",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 25 * * * *" }],
  },
  async ({ step }) =>
    step.run("purge-unconfirmed-reviewer-emails", () =>
      purgeUnconfirmedReviewerEmails(),
    ),
);
