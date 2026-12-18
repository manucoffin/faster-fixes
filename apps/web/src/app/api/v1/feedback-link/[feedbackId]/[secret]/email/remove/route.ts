/**
 * The "Replies by email" card of the Feedback page: "Stop emails" and
 * "Remove address" erase the Reviewer's address and any address awaiting
 * confirmation. Not part of the public API and not in the OpenAPI document.
 */

import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { removeReviewerEmail } from "@/app/_domains/feedback/_services/remove-reviewer-email";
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

// POST /api/v1/feedback-link/:feedbackId/:secret/email/remove — erase the
// Reviewer's address
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // The page's write counter: removing gets no limit of its own.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:submit");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  await removeReviewerEmail({ reviewerId: feedback.reviewerId });

  return new NextResponse(null, {
    status: 204,
    headers: FEEDBACK_PAGE_HEADERS,
  });
}
