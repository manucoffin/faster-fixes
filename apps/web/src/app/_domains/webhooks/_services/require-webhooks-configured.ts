import { PreconditionFailedError } from "@/server/errors/domain-errors";

/**
 * Refuses an action that encrypts or decrypts a Signing secret while the
 * encryption key is missing: create, rotate and reveal.
 */
export function requireWebhooksConfigured(isConfigured: boolean) {
  if (!isConfigured) {
    throw new PreconditionFailedError(
      "Webhooks are not configured on this instance. Set WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY to enable them.",
    );
  }
}
