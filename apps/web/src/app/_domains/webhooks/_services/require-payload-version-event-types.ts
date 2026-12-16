import { BadRequestError } from "@/server/errors/domain-errors";
import { isInPayloadVersionCatalogue } from "../_helpers/webhook-event-type";

/**
 * Refuses a Webhook event type outside the catalogue of the endpoint's
 * Payload version, so a version 1 endpoint never chooses, nor is sent, a type
 * it does not know.
 */
export function requirePayloadVersionEventTypes(
  payloadVersion: number,
  eventTypes: readonly string[],
) {
  const refused = eventTypes.find(
    (type) => !isInPayloadVersionCatalogue(payloadVersion, type),
  );
  if (refused !== undefined) {
    throw new BadRequestError(
      `A version ${payloadVersion} endpoint does not receive ${refused}.`,
    );
  }
}
