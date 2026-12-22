/**
 * The review API's read: everything the public review page needs to show a
 * Video and its Feedback, keyed by the Share link secret. No account and no
 * CORS rule: the page is same-origin.
 */

import { findReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/find-reviewer-email-confirmation";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  reviewLinkNotFound,
  reviewRateLimitResponse,
} from "../_helpers/review-error";
import { findDesignatedVideoReviewer } from "../_services/find-designated-video-reviewer";
import { findSharedVideo } from "../_services/find-shared-video";
import { findVideoReviewerWithEmailCard } from "../_services/find-video-reviewer-with-email-card";
import { listVideoFeedbacks } from "../_services/list-video-feedbacks";
import { updateVideoReviewerShareLink } from "../_services/update-video-reviewer-share-link";

type RouteParams = { params: Promise<{ secret: string }> };

// GET /api/v1/review/:secret — the Video, its Feedback and the caller's
// Reviewer with their "Replies by email" card. With
// `?reviewer=<id>&confirm=<secret>`, it also says which address that secret
// would confirm, and confirms nothing.
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { secret } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  const rateLimit = await checkRateLimit(video.id, "read");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const [reviewer, feedback, playbackUrl, posterUrl, emailConfirmation] =
    await Promise.all([
      findVideoReviewerWithEmailCard(
        req.headers.get("x-reviewer-token"),
        video.id,
      ),
      listVideoFeedbacks({
        videoId: video.id,
        organizationName: video.project.organization.name,
      }),
      getSignedAssetUrl(video.fileAsset),
      video.posterAsset ? getSignedAssetUrl(video.posterAsset) : null,
      readEmailConfirmation(req, video.id),
    ]);

  // The Reviewer's browser opened this link, so emails may point to it.
  if (reviewer) {
    await updateVideoReviewerShareLink({
      reviewerId: reviewer.id,
      shareTokenHash: video.shareTokenHash,
    });
  }

  return NextResponse.json({
    video: {
      id: video.id,
      title: video.title,
      durationMs: video.durationMs,
      width: video.width,
      height: video.height,
      annotationsOpen: video.annotationsOpen,
      playbackUrl,
      posterUrl,
    },
    feedback,
    reviewer,
    organization: { name: video.project.organization.name },
    // Whether the Project emails Reviewers at all: one of its two switches is on.
    sendsReviewerEmails:
      video.project.notifyReviewerOnReply ||
      video.project.notifyReviewerOnResolved,
    emailConfirmation,
  });
}

// Null without a confirmation secret, `invalid` with a dead one. The link
// designates its Reviewer, who need not be the caller.
async function readEmailConfirmation(req: NextRequest, videoId: string) {
  const confirmation = req.nextUrl.searchParams.get("confirm");
  if (confirmation === null) return null;

  const designated = await findDesignatedVideoReviewer(
    req.nextUrl.searchParams.get("reviewer"),
    videoId,
  );
  const found = designated
    ? await findReviewerEmailConfirmation({
        reviewerId: designated.id,
        secret: confirmation,
      })
    : null;
  return found ?? "invalid";
}
