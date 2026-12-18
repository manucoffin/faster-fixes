/**
 * The "Replies by email" card of the Feedback page: "Cancel" drops the
 * address awaiting confirmation, and the Reviewer's address stays as it was.
 * Not part of the public API and not in the OpenAPI document.
 */

import { cancelReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/cancel-reviewer-email-confirmation";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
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

// POST /api/v1/feedback-link/:feedbackId/:secret/email/cancel — drop the
// address awaiting confirmation
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // The page's write counter: cancelling gets no limit of its own.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:submit");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  await cancelReviewerEmailConfirmation({ reviewerId: feedback.reviewerId });

  return new NextResponse(null, {
    status: 204,
    headers: FEEDBACK_PAGE_HEADERS,
  });
}
