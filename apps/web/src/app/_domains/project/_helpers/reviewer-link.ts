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

const SCHEME_REGEX = /^[a-z][a-z0-9+.-]*:\/\//i;
const LOCALHOST_HOST_REGEX = /^(?:localhost|127\.0\.0\.1)(?:[:/?#]|$)/i;

/**
 * A URL a Member pasted, read as `http` or `https`. Without a scheme it is
 * read as `https`, or as `http` for localhost. `null` for any other scheme
 * or a value that is not a URL.
 */
export function parsePastedUrl(input: string): URL | null {
  const value = input.trim();
  if (!value) return null;

  // Only `scheme://` counts as a scheme, so `localhost:3000` is read as a
  // host and a port.
  const withScheme = SCHEME_REGEX.test(value)
    ? value
    : `${LOCALHOST_HOST_REGEX.test(value) ? "http" : "https"}://${value}`;

  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname ? url : null;
  } catch {
    return null;
  }
}

/**
 * The Reviewer link on a given page: the URL kept whole, with `ff_token` set
 * and any `ff_token` already there replaced.
 */
function formatReviewerLinkOnUrl(url: URL, token: string) {
  const link = new URL(url.href);
  link.searchParams.set("ff_token", token);
  return link.href;
}

/**
 * The Reviewer link of a stored Reviewer, and the only place the
 * token is decrypted. On the Project's domain, or on `url` when given.
 * `null` when it cannot be rebuilt: a Reviewer created before the token was
 * stored encrypted, or a value that no longer decrypts.
 */
export function buildReviewerLink({
  domain,
  tokenEncrypted,
  url,
}: {
  domain: string;
  tokenEncrypted: string | null;
  url?: URL;
}) {
  if (!tokenEncrypted) return null;
  let token: string;
  try {
    token = decryptWithKey(tokenEncrypted, getReviewerTokenKey());
  } catch {
    return null;
  }
  return url
    ? formatReviewerLinkOnUrl(url, token)
    : formatReviewerLink(domain, token);
}
