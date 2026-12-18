import {
  checkRateLimit,
  type RateLimitResult,
} from "@/server/rate-limit/check-rate-limit";

/**
 * Charges the counters of asking for a confirmation email, "Send again"
 * included: first the Reviewer's, keyed by the Reviewer so their many
 * Feedback links do not multiply it, then the Project's. A request the
 * Reviewer's counter refuses leaves the Project's budget alone. A request
 * whose address is taken is charged like any other, so counters reveal
 * nothing. Returns the refusing counter's result, or null when both allow.
 */
export async function chargeReviewerEmailConfirmationCounter({
  reviewerId,
  projectId,
}: {
  reviewerId: string;
  projectId: string;
}): Promise<RateLimitResult | null> {
  const perReviewer = await checkRateLimit(
    reviewerId,
    "reviewer-email-confirmation",
  );
  if (!perReviewer.allowed) return perReviewer;

  const perProject = await checkRateLimit(
    projectId,
    "reviewer-email-confirmation:project",
  );
  if (!perProject.allowed) return perProject;

  return null;
}
