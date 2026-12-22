/**
 * Payload version 1 ends with REST API v1 (ADR-0035): while the switch is
 * off, a version 1 endpoint is disabled and cannot be enabled.
 */
export function isWebhookPayloadVersionEnded(
  payloadVersion: number,
  apiV1Enabled: boolean,
): boolean {
  return payloadVersion === 1 && !apiV1Enabled;
}

/** The refusal to enable a version 1 endpoint while the switch is off. */
export const WEBHOOK_PAYLOAD_VERSION_ENDED_MESSAGE =
  "Payload version 1 has ended. Create a version 2 endpoint instead.";
