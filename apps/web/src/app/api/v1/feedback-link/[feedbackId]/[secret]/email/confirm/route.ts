/**
 * The "Replies by email" card of the Feedback page: the link's Reviewer
 * confirms the address awaiting confirmation with the secret of its
 * confirmation email. Opening that email's link only shows the button; this
 * `POST` is the confirmation. Not part of the public API and not in the
 * OpenAPI document.
 */

import { confirmReviewerEmail } from "@/app/_domains/feedback/_services/confirm-reviewer-email";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  FEEDBACK_PAGE_HEADERS,
  feedbackLinkConfirmationDead,
  feedbackLinkNotFound,
  feedbackLinkRateLimitResponse,
} from "../../../../_helpers/feedback-link-error";

type RouteParams = {
  params: Promise<{ feedbackId: string; secret: string }>;
};

const ConfirmReviewerEmailBodySchema = z.object({
  confirmation: z.string().max(200),
});

// POST /api/v1/feedback-link/:feedbackId/:secret/email/confirm — confirm the
// address awaiting confirmation
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // The page's write counter: confirming gets no limit of its own.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:submit");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  const json: unknown = await req.json().catch(() => null);
  const parsed = ConfirmReviewerEmailBodySchema.safeParse(json);
  // A malformed secret is a dead confirmation link like any other.
  if (!parsed.success) return feedbackLinkConfirmationDead();

  const result = await confirmReviewerEmail({
    reviewerId: feedback.reviewerId,
    secret: parsed.data.confirmation,
  });
  if (!result.confirmed) return feedbackLinkConfirmationDead();

  return NextResponse.json(
    { email: result.email },
    { headers: FEEDBACK_PAGE_HEADERS },
  );
}
