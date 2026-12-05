import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";

const MESSAGES: Record<WebhookEndpointUrlRefusal, string> = {
  invalid: "Enter a valid URL.",
  httpsRequired: "Use an HTTPS URL.",
  credentials:
    "Remove the username and password from the URL. Requests are signed instead.",
  privateAddress:
    "This URL points to a private or reserved address. Use a publicly reachable URL.",
};

/**
 * The sentence shown under the URL field for a refused Webhook endpoint URL.
 * On a self-hosted instance a private address names the way out.
 */
export function getWebhookEndpointUrlRefusalMessage(
  reason: WebhookEndpointUrlRefusal,
  { isCloud }: { isCloud: boolean },
): string {
  if (reason === "privateAddress" && !isCloud) {
    return `${MESSAGES.privateAddress} An administrator can allow private ranges with WEBHOOK_ALLOWED_IP_RANGES.`;
  }
  return MESSAGES[reason];
}
