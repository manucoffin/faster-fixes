import { isWebhookPayloadVersionEnded } from "./is-webhook-payload-version-ended";

/**
 * Why a Disabled endpoint is Disabled, as its email and its page say it. Both
 * Faster Fixes causes are stored as `faster_fixes`: while the switch is off,
 * a version 1 endpoint reads as ended whatever disabled it, since it cannot
 * be enabled until the switch is on again.
 */
export function getWebhookEndpointDisabledReason(
  {
    disabledCause,
    payloadVersion,
  }: { disabledCause: string | null; payloadVersion: number },
  apiV1Enabled: boolean,
): "member" | "failures" | "payload_version_ended" {
  if (disabledCause === "member") return "member";
  if (isWebhookPayloadVersionEnded(payloadVersion, apiV1Enabled)) {
    return "payload_version_ended";
  }
  return "failures";
}
