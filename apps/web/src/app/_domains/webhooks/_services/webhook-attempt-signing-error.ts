/**
 * An Attempt that cannot be signed: the endpoint has no valid Signing secret,
 * or the encryption key is missing. A fault of Faster Fixes, not of the
 * endpoint, so nothing is sent or recorded and the runner retries. A plain
 * `Error` subclass rather than a `DomainError` (ADR-0012), so a durable
 * function keeps its retries.
 */
export class WebhookAttemptSigningError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WebhookAttemptSigningError";
  }
}
