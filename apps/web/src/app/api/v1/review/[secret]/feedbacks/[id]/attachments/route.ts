/**
 * The Share link page's first upload step: the Reviewer who owns a Feedback
 * declares a file for a Reply under it and gets the URL that takes it.
 * Identified by the browser-held Reviewer secret; any other holder of the
 * link cannot upload here. Open whether or not the Video's annotations are,
 * as Replies are.
 */

import {
  createReviewerAttachment,
  ReviewerAttachmentStorageFullError,
} from "@/app/_domains/feedback/_services/create-reviewer-attachment";
import { CreateReviewerAttachmentSchema } from "@/app/_domains/feedback/_services/create-reviewer-attachment.schema";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  reviewError,
  reviewInvalidRequest,
  reviewLinkNotFound,
  reviewRateLimitResponse,
  reviewReviewerRequired,
} from "../../../../_helpers/review-error";
import { findSharedVideo } from "../../../../_services/find-shared-video";
import { findVideoReviewer } from "../../../../_services/find-video-reviewer";

type RouteParams = { params: Promise<{ secret: string; id: string }> };

// POST /api/v1/review/:secret/feedbacks/:id/attachments — reserve an upload
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret, id } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  // The Video's existing counter: an upload is a write like a Reply.
  const rateLimit = await checkRateLimit(video.id, "submit");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const reviewer = await findVideoReviewer(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  if (!reviewer) return reviewReviewerRequired();

  const json: unknown = await req.json().catch(() => null);
  const parsed = CreateReviewerAttachmentSchema.safeParse(json ?? {});
  if (!parsed.success) return reviewInvalidRequest(parsed.error);

  try {
    // The Reviewer belongs to this Video, so a Feedback they own is on it.
    const upload = await createReviewerAttachment({
      ...parsed.data,
      feedbackId: id,
      reviewerId: reviewer.id,
    });
    return NextResponse.json(upload, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) {
      return reviewError(
        "This Feedback was not found.",
        "feedback_not_found",
        404,
      );
    }
    if (error instanceof ReviewerAttachmentStorageFullError) {
      return reviewError(error.message, "upload_refused", 403);
    }
    if (error instanceof ForbiddenError) {
      return reviewError(
        "Only the Reviewer who wrote this Feedback can add files under it.",
        "not_feedback_reviewer",
        403,
      );
    }
    if (error instanceof BadRequestError) {
      return reviewError(error.message, "invalid_request", 400);
    }
    throw error;
  }
}
