import { inngest } from "@/server/inngest";
import {
  buildEvent,
  webhookEndpointDeliveryFailedEvent,
  webhookEndpointDisabledEvent,
} from "@/server/inngest/events";

/** The two emails endpoint health asks for. */
export type WebhookEndpointEmail = "firstFailedDelivery" | "endpointDisabled";

const EVENTS = {
  firstFailedDelivery: webhookEndpointDeliveryFailedEvent,
  endpointDisabled: webhookEndpointDisabledEvent,
} as const;

/**
 * Asks for an email about a failing endpoint by sending its internal event;
 * its own durable function sends it and retries the mailer. Never throws: a
 * lost event only costs that email, never an Attempt.
 */
export async function requestWebhookEndpointEmail(
  email: WebhookEndpointEmail,
  endpointId: string,
): Promise<void> {
  try {
    await inngest.send(buildEvent(EVENTS[email], { endpointId }));
  } catch (error) {
    console.error(
      `Could not request the ${email} email of Webhook endpoint ${endpointId}.`,
      error,
    );
  }
}
