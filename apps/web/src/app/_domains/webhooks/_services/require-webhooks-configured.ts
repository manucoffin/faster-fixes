import { WebhooksNotConfiguredError } from "../_helpers/webhook-refusal-errors";

/**
 * Refuses an action that encrypts or decrypts a Signing secret while the
 * encryption key is missing: create, rotate and reveal.
 */
export function requireWebhooksConfigured(isConfigured: boolean) {
  if (!isConfigured) {
    throw new WebhooksNotConfiguredError();
  }
}
