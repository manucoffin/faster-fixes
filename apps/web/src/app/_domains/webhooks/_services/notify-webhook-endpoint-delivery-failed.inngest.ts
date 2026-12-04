import { inngest } from "@/server/inngest";
import { webhookEndpointDeliveryFailedEvent } from "@/server/inngest/events";

import { sendWebhookEndpointDeliveryFailedEmail } from "./send-webhook-endpoint-delivery-failed-email";

/**
 * Sends the "first failed Delivery" email off the Attempt's path, so a mailer
 * failure retries here and never fails an Attempt. A thin shell: the service
 * decides whether the endpoint still warrants it.
 */
export const notifyWebhookEndpointDeliveryFailed = inngest.createFunction(
  {
    id: "notify-webhook-endpoint-delivery-failed",
    retries: 3,
    triggers: [{ event: webhookEndpointDeliveryFailedEvent }],
  },
  async ({ event, step }) =>
    step.run("send-email", () =>
      sendWebhookEndpointDeliveryFailedEmail({
        endpointId: event.data.endpointId,
      }),
    ),
);
