import { inngest } from "@/server/inngest";
import { webhookEndpointDisabledEvent } from "@/server/inngest/events";

import { sendWebhookEndpointDisabledEmail } from "./send-webhook-endpoint-disabled-email";

/**
 * Sends the "endpoint Disabled" email off the Attempt's path, so a mailer
 * failure retries here and never fails an Attempt. A thin shell: the service
 * checks the endpoint is still Disabled by Faster Fixes.
 */
export const notifyWebhookEndpointDisabled = inngest.createFunction(
  {
    id: "notify-webhook-endpoint-disabled",
    retries: 3,
    triggers: [{ event: webhookEndpointDisabledEvent }],
  },
  async ({ event, step }) =>
    step.run("send-email", () =>
      sendWebhookEndpointDisabledEmail({ endpointId: event.data.endpointId }),
    ),
);
