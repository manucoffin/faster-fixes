/**
 * The Stop link's confirmation. The proxy rewrites a `POST` to the Stop link
 * itself here, so the page's confirmation and a mail client's one-click
 * `List-Unsubscribe-Post` reach the same handler. Not part of the public API.
 */

import { isStopLinkSecretValid } from "@/app/_domains/project/_helpers/stop-link";
import { stopReviewerEmails } from "@/app/_domains/project/_services/stop-reviewer-emails";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const STOP_LINK_HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

type RouteParams = {
  params: Promise<{ reviewerId: string; secret: string }>;
};

// POST /stop/:reviewerId/:secret, rewritten — stops the emails to a Reviewer
export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { reviewerId, secret } = await params;

  // A dead link is answered like a live one, without touching the database.
  if (isStopLinkSecretValid(reviewerId, secret)) {
    const rateLimit = await checkRateLimit(reviewerId, "stop-link");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Try again later.", code: "rate_limited" },
        {
          status: 429,
          headers: {
            ...STOP_LINK_HEADERS,
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }
    await stopReviewerEmails({ reviewerId, secret });
  }

  return NextResponse.json({ stopped: true }, { headers: STOP_LINK_HEADERS });
}
