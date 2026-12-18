import { requireEnv } from "@/utils/environment/require-env";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

/** The query parameter that carries the confirmation secret on a page URL. */
const EMAIL_CONFIRMATION_PARAM = "confirm";

// Derived from the auth secret under a purpose label of its own, as the
// Feedback link and the Stop link are (ADR-0039). Rotating that secret kills
// every pending confirmation link.
function getEmailConfirmationKey() {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      "fasterfixes:email-confirmation",
      32,
    ),
  );
}

type EmailConfirmationParts = { reviewerId: string; pendingEmail: string };

/**
 * The secret of a confirmation link. Nothing is stored for it: it holds the
 * address awaiting confirmation, so every email sent for the same address
 * works and replacing the address kills the earlier links.
 */
export function signEmailConfirmation({
  reviewerId,
  pendingEmail,
}: EmailConfirmationParts) {
  return createHmac("sha256", getEmailConfirmationKey())
    .update(`${reviewerId}:${pendingEmail}`)
    .digest("base64url");
}

export function isEmailConfirmationSecretValid(
  secret: string,
  parts: EmailConfirmationParts,
) {
  const expected = Buffer.from(signEmailConfirmation(parts));
  const given = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** A page URL carrying the confirmation secret of the address awaiting. */
export function withEmailConfirmation(
  pageUrl: string,
  parts: EmailConfirmationParts,
) {
  const separator = pageUrl.includes("?") ? "&" : "?";
  return `${pageUrl}${separator}${EMAIL_CONFIRMATION_PARAM}=${signEmailConfirmation(parts)}`;
}

/** How long a confirmation link works, from the last request for its address. */
export const EMAIL_CONFIRMATION_LIFETIME_MS = 7 * 24 * 3_600_000;

type AwaitingConfirmation = {
  id: string;
  pendingEmail: string | null;
  pendingEmailRequestedAt: Date | null;
};

/**
 * The address a confirmation secret confirms, or null when the link no longer
 * works: malformed, for an address no longer awaiting, or older than 7 days.
 * The caller never learns which.
 */
export function getConfirmableEmail(
  secret: string,
  reviewer: AwaitingConfirmation,
  now: Date,
) {
  const { pendingEmail, pendingEmailRequestedAt } = reviewer;
  if (pendingEmail === null || pendingEmailRequestedAt === null) return null;
  if (
    now.getTime() - pendingEmailRequestedAt.getTime() >=
    EMAIL_CONFIRMATION_LIFETIME_MS
  ) {
    return null;
  }
  return isEmailConfirmationSecretValid(secret, {
    reviewerId: reviewer.id,
    pendingEmail,
  })
    ? pendingEmail
    : null;
}
