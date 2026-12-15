/**
 * The review API's Reply: the Reviewer who owns a Feedback answers the team
 * under it, identified by the browser-held Reviewer secret. Any other holder
 * of the Share link reads the Replies and cannot write here. Open whether or
 * not the Video's annotations are, so closing them does not cut a
 * conversation.
 */

import { createReviewerReply } from "@/app/_domains/feedback/_services/create-reviewer-reply";
import { CreateReviewerReplySchema } from "@/app/_domains/feedback/_services/create-reviewer-reply.schema";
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

// POST /api/v1/review/:secret/feedbacks/:id/replies — reply under own Feedback
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret, id } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  const rateLimit = await checkRateLimit(video.id, "submit");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const reviewer = await findVideoReviewer(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  if (!reviewer) return reviewReviewerRequired();

  const json: unknown = await req.json().catch(() => null);
  // A body that is not a JSON object is read as one with no text.
  const parsed = CreateReviewerReplySchema.safeParse(
    typeof json === "object" && json !== null ? json : {},
  );
  if (!parsed.success) return reviewInvalidRequest(parsed.error);

  try {
    // The Reviewer belongs to this Video, so a Feedback they own is on it.
    const reply = await createReviewerReply({
      feedbackId: id,
      body: parsed.data.body,
      actor: { kind: "reviewer", reviewerId: reviewer.id },
    });

    return NextResponse.json(
      {
        id: reply.id,
        body: parsed.data.body,
        createdAt: reply.createdAt,
        author: { kind: "reviewer", name: reviewer.name },
        // A Reply posted here carries no Attachment yet.
        attachments: [],
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof NotFoundError) {
      return reviewError(
        "This Feedback was not found.",
        "feedback_not_found",
        404,
      );
    }
    if (error instanceof ForbiddenError) {
      return reviewError(
        "Only the Reviewer who wrote this Feedback can reply under it.",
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
