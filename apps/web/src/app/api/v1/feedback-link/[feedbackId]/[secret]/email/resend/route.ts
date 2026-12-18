/**
 * The "Replies by email" card of the Feedback page: "Send again" emails the
 * confirmation link of the address awaiting once more. Not part of the public
 * API and not in the OpenAPI document.
 */

import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { resendReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/resend-reviewer-email-confirmation";
import { NotFoundError } from "@/server/errors/domain-errors";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  FEEDBACK_PAGE_HEADERS,
  feedbackLinkNotFound,
  feedbackLinkRateLimitResponse,
} from "../../../../_helpers/feedback-link-error";

type RouteParams = {
  params: Promise<{ feedbackId: string; secret: string }>;
};

// POST /api/v1/feedback-link/:feedbackId/:secret/email/resend — send the
// confirmation link again
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // The counter of asking for a link: "Send again" has none of its own.
  const rateLimit = await checkRateLimit(
    feedback.reviewerId,
    "reviewer-email-confirmation",
  );
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  try {
    await resendReviewerEmailConfirmation({
      reviewerId: feedback.reviewerId,
      feedbackId: feedback.id,
    });
  } catch (error) {
    // A Reviewer deleted since the link was checked is a dead link too.
    if (error instanceof NotFoundError) return feedbackLinkNotFound();
    throw error;
  }

  return new NextResponse(null, {
    status: 204,
    headers: FEEDBACK_PAGE_HEADERS,
  });
}
