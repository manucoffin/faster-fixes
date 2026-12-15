/**
 * The Feedback page's first upload step: the link's Reviewer declares a file
 * and gets the URL that takes it. Not part of the public API and not in the
 * OpenAPI document.
 */

import { createReviewerAttachment } from "@/app/_domains/feedback/_services/create-reviewer-attachment";
import { CreateReviewerAttachmentSchema } from "@/app/_domains/feedback/_services/create-reviewer-attachment.schema";
import { findLinkedFeedback } from "@/app/_domains/feedback/_services/find-linked-feedback";
import { NotFoundError } from "@/server/errors/domain-errors";
import { domainErrorResponse } from "@/server/errors/http-response";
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

// POST /api/v1/feedback-link/:feedbackId/:secret/attachments — reserve an upload
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // Counted before the body is read, so a refused declaration still spends one.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:upload");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  const json: unknown = await req.json().catch(() => null);
  const parsed = CreateReviewerAttachmentSchema.safeParse(json ?? {});
  if (!parsed.success) return feedbackLinkInvalidRequest(parsed.error);

  try {
    const upload = await createReviewerAttachment({
      ...parsed.data,
      feedbackId: feedback.id,
      reviewerId: feedback.reviewerId,
    });

    return NextResponse.json(upload, {
      status: 201,
      headers: FEEDBACK_PAGE_HEADERS,
    });
  } catch (error) {
    // A Feedback deleted since the link was checked is a dead link too.
    if (error instanceof NotFoundError) return feedbackLinkNotFound();
    const response = domainErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
