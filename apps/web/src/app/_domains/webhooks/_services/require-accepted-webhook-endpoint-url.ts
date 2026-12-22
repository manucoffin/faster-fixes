import { getWebhookEndpointUrlRefusalMessage } from "../_helpers/get-webhook-endpoint-url-refusal-message";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import { WebhookEndpointUrlRefusedError } from "../_helpers/webhook-endpoint-url-refused-error";

/**
 * Runs the registration check on a URL and refuses it with the sentence the
 * form shows under the URL field.
 */
export async function requireAcceptedWebhookEndpointUrl(
  url: string,
  {
    getUrlRefusal,
    isCloud,
  }: {
    getUrlRefusal: (url: string) => Promise<WebhookEndpointUrlRefusal | null>;
    isCloud: boolean;
  },
) {
  const refusal = await getUrlRefusal(url);
  if (refusal !== null) {
    throw new WebhookEndpointUrlRefusedError(
      refusal,
      getWebhookEndpointUrlRefusalMessage(refusal, { isCloud }),
    );
  }
}
