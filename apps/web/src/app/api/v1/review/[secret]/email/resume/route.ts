/**
 * The "Replies by email" card of the Share link page: "Turn emails back on"
 * erases the stop the Reviewer's address recorded with the Stop link. Not
 * part of the public API and not in the OpenAPI document.
 */

import { resumeReviewerEmails } from "@/app/_domains/feedback/_services/resume-reviewer-emails";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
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

// POST /api/v1/review/:secret/email/resume — turn emails back on
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  // The page's write counter: this act gets no limit of its own.
  const rateLimit = await checkRateLimit(video.id, "submit");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const reviewer = await findVideoReviewer(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  if (!reviewer) return reviewReviewerRequired();

  await resumeReviewerEmails({ reviewerId: reviewer.id });

  // The card's new state: reading the whole page again would reload the
  // Video, whose playback URL every read signs anew.
  const after = await findVideoReviewerWithEmailCard(
    req.headers.get("x-reviewer-token"),
    video.id,
  );
  return NextResponse.json({ emailCard: after?.emailCard ?? null });
}
