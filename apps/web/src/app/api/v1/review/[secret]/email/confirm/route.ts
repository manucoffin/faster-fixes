/**
 * The "Replies by email" card of the Share link page: the Reviewer a
 * confirmation link designates confirms the address awaiting confirmation
 * with the secret of its email. Opening that email's link only shows the
 * button; this `POST` is the confirmation. It needs the Share link and the
 * confirmation secret only, so it works on a device that never claimed the
 * name, and that browser does not become the Reviewer. Not part of the public
 * API and not in the OpenAPI document.
 */

import { confirmReviewerEmail } from "@/app/_domains/feedback/_services/confirm-reviewer-email";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  reviewConfirmationDead,
  reviewLinkNotFound,
  reviewRateLimitResponse,
} from "../../../_helpers/review-error";
import { findDesignatedVideoReviewer } from "../../../_services/find-designated-video-reviewer";
import { findSharedVideo } from "../../../_services/find-shared-video";

type RouteParams = { params: Promise<{ secret: string }> };

const ConfirmVideoReviewerEmailBodySchema = z.object({
  reviewerId: z.string().max(100),
  confirmation: z.string().max(200),
});

// POST /api/v1/review/:secret/email/confirm — confirm the address awaiting
// confirmation
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { secret } = await params;

  const video = await findSharedVideo(secret);
  if (!video) return reviewLinkNotFound();

  // The page's write counter: confirming gets no limit of its own.
  const rateLimit = await checkRateLimit(video.id, "submit");
  if (!rateLimit.allowed) return reviewRateLimitResponse(rateLimit);

  const json: unknown = await req.json().catch(() => null);
  const parsed = ConfirmVideoReviewerEmailBodySchema.safeParse(json);
  // A malformed link is a dead confirmation link like any other.
  if (!parsed.success) return reviewConfirmationDead();

  const reviewer = await findDesignatedVideoReviewer(
    parsed.data.reviewerId,
    video.id,
  );
  if (!reviewer) return reviewConfirmationDead();

  const result = await confirmReviewerEmail({
    reviewerId: reviewer.id,
    secret: parsed.data.confirmation,
  });
  if (!result.confirmed) return reviewConfirmationDead();

  return NextResponse.json({ email: result.email });
}
