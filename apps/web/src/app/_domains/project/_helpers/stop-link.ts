import { APP_URL } from "@/app/_constants/app";
import { requireEnv } from "@/utils/environment/require-env";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

// Each key is derived from the auth secret under a purpose label of its own,
// as the Feedback link's is (ADR-0039). Rotating that secret kills every
// Stop link and forgets every stop.
function deriveKey(label: string) {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      label,
      32,
    ),
  );
}

/**
 * The secret part of a Reviewer's Stop link. It depends on the Reviewer's id
 * alone, so "New link" leaves the Stop links of earlier emails working.
 */
export function signStopLink(reviewerId: string) {
  return createHmac("sha256", deriveKey("fasterfixes:stop-link"))
    .update(reviewerId)
    .digest("base64url");
}

export function isStopLinkSecretValid(reviewerId: string, secret: string) {
  const expected = Buffer.from(signStopLink(reviewerId));
  const given = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function buildStopLinkUrl(reviewerId: string) {
  return `${APP_URL}/stop/${encodeURIComponent(reviewerId)}/${signStopLink(reviewerId)}`;
}

/**
 * The Stop link of a Reviewer and the two headers every email to them
 * carries, so a mail client's own unsubscribe button stops in one `POST`.
 */
export function buildStopLink(reviewerId: string) {
  const url = buildStopLinkUrl(reviewerId);
  return {
    url,
    headers: {
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** A keyed hash of the normalised address: what a stop records, never the address. */
export function fingerprintReviewerEmail(email: string) {
  return createHmac("sha256", deriveKey("fasterfixes:stopped-email"))
    .update(email.trim().toLowerCase())
    .digest("base64url");
}

type ReviewerEmailState = {
  email: string | null;
  stoppedEmailFingerprints: string[];
};

/** Whether the Reviewer's current address used the Stop link. */
export function areReviewerEmailsStopped({
  email,
  stoppedEmailFingerprints,
}: ReviewerEmailState) {
  return (
    email !== null &&
    stoppedEmailFingerprints.includes(fingerprintReviewerEmail(email))
  );
}

/** Whether anything may be emailed to a Reviewer at all. */
export function canEmailReviewer(
  reviewer: ReviewerEmailState & { isActive: boolean },
) {
  return (
    reviewer.isActive &&
    reviewer.email !== null &&
    !areReviewerEmailsStopped(reviewer)
  );
}
