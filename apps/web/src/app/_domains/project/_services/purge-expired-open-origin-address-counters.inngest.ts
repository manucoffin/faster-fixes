import { inngest } from "@/server/inngest";
import { purgeOpenOriginAddressCounters } from "./purge-open-origin-address-counters";

/**
 * Every hour, deletes the counters per address of the Open origins whose
 * window is over. A thin shell: the purge service decides what goes.
 */
export const purgeExpiredOpenOriginAddressCounters = inngest.createFunction(
  {
    id: "purge-expired-open-origin-address-counters",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 5 * * * *" }],
  },
  async ({ step }) =>
    step.run("purge-address-counters", () => purgeOpenOriginAddressCounters()),
);
