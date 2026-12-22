/**
 * The Feedback page's write: a Reply posted by the link's Reviewer. Not part
 * of the public API and not in the OpenAPI document.
 */

import { createReviewerReply } from "@/app/_domains/feedback/_services/create-reviewer-reply";
import { CreateReviewerReplySchema } from "@/app/_domains/feedback/_services/create-reviewer-reply.schema";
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

// POST /api/v1/feedback-link/:feedbackId/:secret/replies — post a Reply
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { feedbackId, secret } = await params;

  const feedback = await findLinkedFeedback({ feedbackId, secret });
  if (!feedback) return feedbackLinkNotFound();

  // Counted before the body is read, so a refused body still spends one.
  const rateLimit = await checkRateLimit(feedback.id, "feedback-page:submit");
  if (!rateLimit.allowed) return feedbackLinkRateLimitResponse(rateLimit);

  const json: unknown = await req.json().catch(() => null);
  // A body that is not a JSON object is read as one with no text.
  const parsed = CreateReviewerReplySchema.safeParse(
    typeof json === "object" && json !== null ? json : {},
  );
  if (!parsed.success) return feedbackLinkInvalidRequest(parsed.error);

  try {
    const reply = await createReviewerReply({
      feedbackId: feedback.id,
      body: parsed.data.body,
      attachmentIds: parsed.data.attachmentIds,
      actor: { kind: "reviewer", reviewerId: feedback.reviewerId },
    });

    return NextResponse.json(
      { id: reply.id },
      { status: 201, headers: FEEDBACK_PAGE_HEADERS },
    );
  } catch (error) {
    // A Feedback deleted since the link was checked is a dead link too.
    if (error instanceof NotFoundError) return feedbackLinkNotFound();
    const response = domainErrorResponse(error);
    if (response) return response;
    throw error;
  }
}
