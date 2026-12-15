/**
 * The Feedback page's last upload step: once the file is at the upload URL,
 * the Attachment becomes `ready` and is returned as a chip draws it. Not part
 * of the public API and not in the OpenAPI document.
 */

import { completeReviewerAttachment } from "@/app/_domains/feedback/_services/complete-reviewer-attachment";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { domainErrorResponse } from "@/server/errors/http-response";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  FEEDBACK_PAGE_HEADERS,
  feedbackLinkNotFound,
  feedbackLinkRateLimitResponse,
} from "../../../../../_helpers/feedback-link-error";

type RouteParams = {
  params: Promise<{ feedbackId: string; secret: string; attachmentId: string }>;
};

// POST /api/v1/feedback-link/:feedbackId/:secret/attachments/:attachmentId/complete
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret, attachmentId } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // The upload itself was counted when reserved; a completion costs a read.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:read");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  try {
    const attachment = await completeReviewerAttachment({
      attachmentId,
      reviewerId: feedback.reviewerId,
    });
    return NextResponse.json(attachment, { headers: FEEDBACK_PAGE_HEADERS });
  } catch (error) {
    const response = domainErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
