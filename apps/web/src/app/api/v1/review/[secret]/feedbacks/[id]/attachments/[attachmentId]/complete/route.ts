/**
 * The Share link page's last upload step: once the file is at the upload URL,
 * the Attachment becomes `ready` and is returned as a chip draws it. Only the
 * Reviewer who reserved it completes it: to anyone else it does not exist.
 */

import { completeReviewerAttachment } from "@/app/_domains/feedback/_services/complete-reviewer-attachment";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  reviewError,
  reviewLinkNotFound,
  reviewRateLimitResponse,
  reviewReviewerRequired,
} from "../../../../../../_helpers/review-error";
import { findSharedVideo } from "../../../../../../_services/find-shared-video";
import { findVideoReviewer } from "../../../../../../_services/find-video-reviewer";

type RouteParams = {
  params: Promise<{ secret: string; id: string; attachmentId: string }>;
};

// POST /api/v1/review/:secret/feedbacks/:id/attachments/:attachmentId/complete
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret, attachmentId } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  // The upload was counted when reserved; a completion costs a read.
  const rateLimit = await checkRateLimit(video.id, "read");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const reviewer = await findVideoReviewer(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  if (!reviewer) return reviewReviewerRequired();

  try {
    const attachment = await completeReviewerAttachment({
      attachmentId,
      reviewerId: reviewer.id,
    });
    return NextResponse.json(attachment);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return reviewError(
        "This Attachment was not found.",
        "attachment_not_found",
        404,
      );
    }
    if (error instanceof ConflictError) {
      return reviewError(error.message, "attachment_not_uploaded", 409);
    }
    if (error instanceof BadRequestError) {
      return reviewError(error.message, "attachment_type_mismatch", 400);
    }
    throw error;
  }
}
