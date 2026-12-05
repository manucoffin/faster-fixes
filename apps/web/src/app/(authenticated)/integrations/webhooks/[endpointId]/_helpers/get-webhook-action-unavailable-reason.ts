import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";

/**
 * Why "Send test event" and "Redeliver" are unavailable on this endpoint,
 * null when they are not: the services' own refusals, so a button never
 * leads to one.
 */
export function getWebhookActionUnavailableReason({
  hasWebhooksFeature,
  isConfigured,
}: Pick<GetWebhookEndpointOutput, "hasWebhooksFeature" | "isConfigured">) {
  if (!hasWebhooksFeature) return "Webhooks are available on Pro and Agency.";
  if (!isConfigured) {
    return "Webhooks are not configured on this instance. Set WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY to enable them.";
  }
  return null;
}
