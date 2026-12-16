import { inngest } from "@/server/inngest";

import { disableEndedWebhookEndpoints } from "./disable-ended-webhook-endpoints";

/**
 * Once a day, disables the version 1 Webhook endpoints while REST API v1 is
 * turned off, so an endpoint created or left enabled since is caught at the
 * next run. A thin shell: the service checks the switch.
 */
export const disablePayloadVersion1Endpoints = inngest.createFunction(
  {
    id: "disable-payload-version-1-endpoints",
    retries: 2,
    triggers: [{ cron: "TZ=UTC 0 9 * * *" }],
  },
  async ({ step }) =>
    step.run("disable-endpoints", () => disableEndedWebhookEndpoints()),
);
