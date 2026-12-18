import type { RateLimitResult } from "@/server/rate-limit/check-rate-limit";
import { NextResponse } from "next/server";
import type { z } from "zod";

// The Feedback page is opened from an email: it is never cached, indexed or
// named as a referrer.
export const FEEDBACK_PAGE_HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

function feedbackLinkError(
  message: string,
  code: string,
  status: number,
  headers: Record<string, string> = {},
): NextResponse {
  return NextResponse.json(
    { error: message, code },
    { status, headers: { ...FEEDBACK_PAGE_HEADERS, ...headers } },
  );
}

/** Every dead link gets this answer, so a link reveals nothing. */
export function feedbackLinkNotFound(): NextResponse {
  return feedbackLinkError("This link no longer works.", "link_not_found", 404);
}

/**
 * A confirmation secret that no longer confirms anything: malformed, expired,
 * superseded, cancelled or for an address taken meanwhile. One answer for all.
 */
export function feedbackLinkConfirmationDead(): NextResponse {
  return feedbackLinkError(
    "This confirmation link no longer works. Enter your address again.",
    "confirmation_link_dead",
    410,
  );
}

/** A body the route's schema refused, answered with the first issue's message. */
export function feedbackLinkInvalidRequest(error: z.ZodError): NextResponse {
  return feedbackLinkError(
    error.issues[0]?.message ?? "The request is invalid.",
    "invalid_request",
    400,
  );
}

export function feedbackLinkRateLimitResponse(
  result: RateLimitResult,
): NextResponse {
  return feedbackLinkError(
    `Rate limit exceeded. Retry after ${result.retryAfterSeconds} seconds.`,
    "rate_limited",
    429,
    {
      "Retry-After": String(result.retryAfterSeconds),
      "X-RateLimit-Limit": String(result.limit),
      "X-RateLimit-Remaining": String(result.remaining),
      "X-RateLimit-Reset": String(Math.floor(result.resetAt / 1000)),
    },
  );
}
