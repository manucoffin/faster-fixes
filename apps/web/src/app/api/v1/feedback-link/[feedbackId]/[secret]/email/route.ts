/**
 * The "Replies by email" card of the Feedback page: the link's Reviewer asks
 * for a confirmation link for an address. Not part of the public API and not
 * in the OpenAPI document.
 */

import { requestReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/request-reviewer-email-confirmation";
import { RequestReviewerEmailConfirmationSchema } from "@/app/_domains/feedback/_services/request-reviewer-email-confirmation.schema";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { NotFoundError } from "@/server/errors/domain-errors";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  FEEDBACK_PAGE_HEADERS,
  feedbackLinkInvalidRequest,
  feedbackLinkNotFound,
  feedbackLinkRateLimitResponse,
} from "../../../_helpers/feedback-link-error";

type RouteParams = {
  params: Promise<{ feedbackId: string; secret: string }>;
};

// POST /api/v1/feedback-link/:feedbackId/:secret/email — ask for a
// confirmation link
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  const json: unknown = await req.json().catch(() => null);
  const parsed = RequestReviewerEmailConfirmationSchema.safeParse(
    typeof json === "object" && json !== null ? json : {},
  );
  if (!parsed.success) return feedbackLinkInvalidRequest(parsed.error);

  // Keyed by the Reviewer, whichever of their Feedback links it came through.
  const rateLimit = await checkRateLimit(
    feedback.reviewerId,
    "reviewer-email-confirmation",
  );
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  try {
    await requestReviewerEmailConfirmation({
      reviewerId: feedback.reviewerId,
      feedbackId: feedback.id,
      email: parsed.data.email,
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
