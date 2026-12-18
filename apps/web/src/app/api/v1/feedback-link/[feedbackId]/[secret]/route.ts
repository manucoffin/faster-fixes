/**
 * The Feedback page's read: what a Reviewer sees of one Feedback, keyed by its
 * Feedback link. Not part of the public API and not in the OpenAPI document.
 * No account and no CORS rule: the page is same-origin.
 */

import { findReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/find-reviewer-email-confirmation";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  FEEDBACK_PAGE_HEADERS,
  feedbackLinkNotFound,
  feedbackLinkRateLimitResponse,
} from "../../_helpers/feedback-link-error";

type RouteParams = {
  params: Promise<{ feedbackId: string; secret: string }>;
};

// GET /api/v1/feedback-link/:feedbackId/:secret — the Feedback page's data.
// With `?confirm=<secret>`, it also says which address that secret would
// confirm, and confirms nothing.
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:read");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  const confirmation = req.nextUrl.searchParams.get("confirm");
  const emailConfirmation =
    confirmation === null
      ? null
      : await findReviewerEmailConfirmation({
          reviewerId: feedback.reviewerId,
          secret: confirmation,
        });

  const screenshotUrl = feedback.screenshot
    ? await getSignedAssetUrl(feedback.screenshot)
    : null;

  return NextResponse.json(
    {
      organization: { name: feedback.organizationName },
      project: { domain: feedback.projectDomain },
      feedback: {
        id: feedback.id,
        status: feedback.status,
        description: feedback.description,
        pageUrl: feedback.pageUrl,
        screenshotUrl,
        attachments: feedback.attachments,
      },
      replies: feedback.replies,
      emailCard: feedback.emailCard,
      // Null without a confirmation secret, `invalid` with a dead one.
      emailConfirmation:
        confirmation === null ? null : (emailConfirmation ?? "invalid"),
    },
    { headers: FEEDBACK_PAGE_HEADERS },
  );
}
