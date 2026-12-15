import { decryptWithKey, encryptWithKey } from "@/utils/crypto/aes-gcm";
import { requireEnv } from "@/utils/environment/require-env";
import { createHash, hkdfSync, randomBytes } from "node:crypto";

// The ADR-0003 cipher under a key derived from the auth secret with a purpose
// label of its own (ADR-0040), so a self-hosted instance adds no variable.
// Rotating that secret leaves every token valid, matched by its hash, and
// every Reviewer link impossible to rebuild until "New link".
function getReviewerTokenKey() {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      "fasterfixes:reviewer-token",
      32,
    ),
  );
}

/**
 * A new Reviewer token: `hash` is what a request is matched against,
 * `encrypted` lets the instance rebuild the Reviewer link later, and `raw`
 * is never stored.
 */
export function generateReviewerToken() {
  const raw = randomBytes(24).toString("hex");
  return {
    raw,
    hash: createHash("sha256").update(raw).digest("hex"),
    encrypted: encryptWithKey(raw, getReviewerTokenKey()),
  };
}

/** The Reviewer link carrying a token, always on the Project's domain. */
export function formatReviewerLink(domain: string, token: string) {
  return `https://${domain}?ff_token=${token}`;
}

/**
 * The Reviewer link of a stored Reviewer, and the only place the
 * token is decrypted. `null` when it cannot be rebuilt: a Reviewer created
 * before the token was stored encrypted, or a value that no longer decrypts.
 */
export function buildReviewerLink({
  domain,
  tokenEncrypted,
}: {
  domain: string;
  tokenEncrypted: string | null;
}) {
  if (!tokenEncrypted) return null;
  try {
    return formatReviewerLink(
      domain,
      decryptWithKey(tokenEncrypted, getReviewerTokenKey()),
    );
  } catch {
    return null;
  }
}
