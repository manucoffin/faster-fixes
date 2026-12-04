/**
 * Why the registration check refuses a Webhook endpoint URL, one reason a form
 * maps to the sentence under the URL field.
 */
export type WebhookEndpointUrlRefusal =
  | "invalid"
  | "httpsRequired"
  | "credentials"
  | "privateAddress";
