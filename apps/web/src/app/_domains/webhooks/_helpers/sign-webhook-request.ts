import { createHmac } from "crypto";

import type { SigningSecretState } from "../_types/signing-secret";
import { getValidSigningSecrets } from "./get-valid-signing-secrets";
import { SIGNING_SECRET_PREFIX } from "./webhook-limits";

/** A stored Signing secret with its plaintext, decrypted by the caller. */
export type SigningSecretForSigning = SigningSecretState & { secret: string };

export type WebhookSignatureHeaders = {
  "webhook-id": string;
  "webhook-timestamp": string;
  "webhook-signature": string;
};

/**
 * The Standard Webhooks headers of one Attempt (ADR-0033): one `v1` signature
 * per Signing secret valid at `timestamp`, newest first, each an HMAC-SHA256
 * of `id.timestamp.body` keyed with the bytes the secret encodes. `body` must
 * be the exact text sent. Null when no secret is valid: nothing is sent
 * unsigned.
 */
export function signWebhookRequest({
  body,
  webhookEventId,
  timestamp,
  secrets,
}: {
  body: string;
  webhookEventId: string;
  timestamp: Date;
  secrets: readonly SigningSecretForSigning[];
}): WebhookSignatureHeaders | null {
  const validSecrets = getValidSigningSecrets(secrets, timestamp);
  if (validSecrets.length === 0) return null;

  const seconds = Math.floor(timestamp.getTime() / 1000).toString();
  const signedContent = `${webhookEventId}.${seconds}.${body}`;
  const signatures = validSecrets.map(({ secret }) => {
    const key = Buffer.from(
      secret.slice(SIGNING_SECRET_PREFIX.length),
      "base64",
    );
    const digest = createHmac("sha256", key)
      .update(signedContent)
      .digest("base64");
    return `v1,${digest}`;
  });

  return {
    "webhook-id": webhookEventId,
    "webhook-timestamp": seconds,
    "webhook-signature": signatures.join(" "),
  };
}
