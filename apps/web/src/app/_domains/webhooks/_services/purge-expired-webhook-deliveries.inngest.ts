import { inngest } from "@/server/inngest";
import { purgeWebhookDeliveries } from "./purge-webhook-deliveries";

/**
 * Once a day, deletes the Deliveries, Attempts and Webhook events past their
 * 30 days and clears any snapshot a cascade left behind. A thin shell: the
 * purge service decides what goes.
 */
export const purgeExpiredWebhookDeliveries = inngest.createFunction(
  {
    id: "purge-expired-webhook-deliveries",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 30 3 * * *" }],
  },
  async ({ step }) =>
    step.run("purge-deliveries", () => purgeWebhookDeliveries()),
);
