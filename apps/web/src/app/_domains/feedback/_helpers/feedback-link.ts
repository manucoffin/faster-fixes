import { APP_URL } from "@/app/_constants/app";
import { requireEnv } from "@/utils/environment/require-env";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

type FeedbackLinkParts = {
  feedbackId: string;
  reviewerId: string;
  linkGeneration: string;
};

// Derived from the auth secret under a purpose label of its own (ADR-0039),
// so no environment variable is added. Rotating that secret kills every link.
function getFeedbackLinkKey() {
  return Buffer.from(
    hkdfSync(
      "sha256",
      requireEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET),
      "",
      "fasterfixes:feedback-link",
      32,
    ),
  );
}

/** The secret part of a Feedback link: nothing per Feedback is stored. */
export function signFeedbackLink({
  feedbackId,
  reviewerId,
  linkGeneration,
}: FeedbackLinkParts) {
  return createHmac("sha256", getFeedbackLinkKey())
    .update(`${feedbackId}:${reviewerId}:${linkGeneration}`)
    .digest("base64url");
}

export function isFeedbackLinkSecretValid(
  secret: string,
  parts: FeedbackLinkParts,
) {
  const expected = Buffer.from(signFeedbackLink(parts));
  const given = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function buildFeedbackLinkUrl(parts: FeedbackLinkParts) {
  return `${APP_URL}/feedback/${encodeURIComponent(parts.feedbackId)}/${signFeedbackLink(parts)}`;
}
