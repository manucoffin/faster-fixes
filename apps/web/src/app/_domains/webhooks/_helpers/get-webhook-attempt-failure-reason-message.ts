import type { WebhookAttemptFailureReason } from "../_types/webhook-attempt-failure-reason";

// Fixed sentences: none names the address a URL resolved to, so the log
// cannot be used to map a network (ADR-0034).
const MESSAGES: Record<WebhookAttemptFailureReason, string> = {
  blockedDestination:
    "Blocked: the URL resolved to a private or reserved address.",
  timeout: "Timed out: no complete response within 10 seconds.",
  dnsFailure: "DNS failure: the URL's host name could not be resolved.",
  connectionFailure: "Connection failed: the server could not be reached.",
  tlsFailure: "TLS failure: a secure connection could not be established.",
  schemeRefused: "Refused: the URL's scheme is not allowed on this instance.",
  other: "The request failed before a response was received.",
};

/** The sentence an Attempt's log stores for a failure with no response. */
export function getWebhookAttemptFailureReasonMessage(
  reason: WebhookAttemptFailureReason,
): string {
  return MESSAGES[reason];
}
