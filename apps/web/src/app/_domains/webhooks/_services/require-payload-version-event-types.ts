import { isInPayloadVersionCatalogue } from "../_helpers/webhook-event-type";
import { WebhookEventTypeRefusedError } from "../_helpers/webhook-refusal-errors";

/**
 * Refuses a Webhook event type outside the catalogue of the endpoint's
 * Payload version, so a version 1 endpoint never chooses, nor is sent, a type
 * it does not know.
 */
export function requirePayloadVersionEventTypes(
  payloadVersion: number,
  eventTypes: readonly string[],
) {
  const index = eventTypes.findIndex(
    (type) => !isInPayloadVersionCatalogue(payloadVersion, type),
  );
  if (index !== -1) {
    throw new WebhookEventTypeRefusedError(
      index,
      `A version ${payloadVersion} endpoint does not receive ${eventTypes[index]}.`,
    );
  }
}
