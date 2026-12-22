/**
 * The "Replies by email" card of the Share link page: "Send again" emails the
 * confirmation link of the address awaiting once more. Shares the counters of
 * asking for one. Not part of the public API and not in the OpenAPI document.
 */

import { chargeReviewerEmailConfirmationCounter } from "@/app/_domains/feedback/_services/charge-reviewer-email-confirmation-counter";
import { resendReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/resend-reviewer-email-confirmation";
import { NotFoundError } from "@/server/errors/domain-errors";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  reviewLinkNotFound,
  reviewRateLimitResponse,
  reviewReviewerRequired,
} from "../../../_helpers/review-error";
import { findSharedVideo } from "../../../_services/find-shared-video";
import { findVideoReviewer } from "../../../_services/find-video-reviewer";
import { findVideoReviewerWithEmailCard } from "../../../_services/find-video-reviewer-with-email-card";

type RouteParams = { params: Promise<{ secret: string }> };

// POST /api/v1/review/:secret/email/resend — send the confirmation link again
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  const reviewer = await findVideoReviewer(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  if (!reviewer) return reviewReviewerRequired();

  const refused = await chargeReviewerEmailConfirmationCounter({
    reviewerId: reviewer.id,
    projectId: video.projectId,
  });
  if (refused) return reviewRateLimitResponse(refused);

  try {
    await resendReviewerEmailConfirmation({
      reviewerId: reviewer.id,
      feedbackId: null,
    });
  } catch (error) {
    if (error instanceof NotFoundError) return reviewReviewerRequired();
    throw error;
  }

  // The card's new state: reading the whole page again would reload the
  // Video, whose playback URL every read signs anew.
  const after = await findVideoReviewerWithEmailCard(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  return NextResponse.json({ emailCard: after?.emailCard ?? null });
}
