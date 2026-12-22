import { inngest } from "@/server/inngest";
import { purgeIdempotencyKeys } from "./purge-idempotency-keys";

/**
 * Every hour, deletes the `Idempotency-Key` records past their 24 hours. A
 * thin shell: the purge service decides what goes.
 */
export const purgeExpiredIdempotencyKeys = inngest.createFunction(
  {
    id: "purge-expired-idempotency-keys",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 15 * * * *" }],
  },
  async ({ step }) =>
    step.run("purge-idempotency-keys", () => purgeIdempotencyKeys()),
);
