import { inngest } from "@/server/inngest";
import { webhookDeliveryRequestedEvent } from "@/server/inngest/events";
import { isCloud } from "@/utils/environment/env";
import { RetryAfterError } from "inngest";
import {
  WEBHOOK_DELIVERY_CONCURRENCY_CEILING_CLOUD,
  WEBHOOK_DELIVERY_CONCURRENCY_CEILING_SELF_HOSTED,
  WEBHOOK_DELIVERY_CONCURRENCY_PER_ENDPOINT,
} from "../_helpers/webhook-limits";
import { runWebhookAttempt } from "./run-webhook-attempt";
import { stopGivenUpWebhookDelivery } from "./stop-given-up-webhook-delivery";

/**
 * Runs the automatic Attempts of one Delivery. A thin shell: the run one
 * Attempt service decides whether to send, when to retry and when the
 * Delivery is over. Each retry re-enters the same step, so the service runs
 * again and counts its Attempts in the store.
 */
export const deliverWebhookDelivery = inngest.createFunction(
  {
    id: "deliver-webhook-delivery",
    // Only a margin: 7 of these carry the Attempt schedule, the rest absorb
    // infrastructure failures (database down, unreadable secret) so they
    // never end a Delivery before its eighth Attempt.
    retries: 20,
    concurrency: [
      {
        key: "event.data.endpointId",
        limit: WEBHOOK_DELIVERY_CONCURRENCY_PER_ENDPOINT,
      },
      {
        // The cloud shares the runner's Free plan with the Integrations.
        limit: isCloud()
          ? WEBHOOK_DELIVERY_CONCURRENCY_CEILING_CLOUD
          : WEBHOOK_DELIVERY_CONCURRENCY_CEILING_SELF_HOSTED,
      },
    ],
    triggers: [{ event: webhookDeliveryRequestedEvent }],
    onFailure: async ({ event, step }) => {
      // The failure event carries the triggering event untyped.
      const { deliveryId } = webhookDeliveryRequestedEvent.schema.parse(
        event.data.event.data,
      );
      await step.run("stop-given-up-delivery", () =>
        stopGivenUpWebhookDelivery({ deliveryId }),
      );
    },
  },
  async ({ event, step }) => {
    const { deliveryId } = event.data;

    return step.run("run-attempt", async () => {
      const result = await runWebhookAttempt({ deliveryId, mode: "automatic" });
      // An explicit time, so the runner's retry interval setting never
      // changes the documented schedule.
      if (result.retryAt) {
        throw new RetryAfterError(
          `Delivery ${deliveryId} retries at ${result.retryAt.toISOString()}.`,
          result.retryAt,
        );
      }
      return result;
    });
  },
);
