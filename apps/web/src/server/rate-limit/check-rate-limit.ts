import "server-only";

import { prisma } from "@workspace/db";
import crypto from "crypto";

type RateLimitConfig = {
  /** Max requests allowed within the window */
  max: number;
  /** Window duration in milliseconds */
  windowMs: number;
};

const RATE_LIMITS = {
  // An abuse backstop shared by every Reviewer of a Project; the plan's
  // Feedback limit is the real ceiling. Sized for a live review session.
  submit: { max: 500, windowMs: 3_600_000 },
  read: { max: 1000, windowMs: 3_600_000 },
  // The counters of an Open origin, charged by visitors and browser-held
  // tokens instead of `submit` and `read`, so spam never blocks invited
  // Reviewers. The same values on every Plan and every instance. The
  // `:address` counters are keyed by a fingerprint of the caller's address and
  // the Project, never the address itself.
  "open:submit:address": { max: 60, windowMs: 3_600_000 },
  "open:create:address": { max: 10, windowMs: 3_600_000 },
  "open:submit": { max: 100, windowMs: 3_600_000 },
  "open:create": { max: 100, windowMs: 3_600_000 },
  "open:read": { max: 1000, windowMs: 3_600_000 },
  // Per Feedback, on every instance: a leaked Feedback link cannot be
  // hammered, whatever the caller's address.
  "feedback-page:read": { max: 1000, windowMs: 3_600_000 },
  "feedback-page:submit": { max: 60, windowMs: 3_600_000 },
  // The Attachments a Reviewer uploads from the Feedback page, per Feedback:
  // a leaked Feedback link cannot fill the Organization's Attachment storage.
  "feedback-page:upload": { max: 30, windowMs: 3_600_000 },
  // The confirmation emails a Reviewer asks for from the "Replies by email"
  // card, per Reviewer and not per Feedback, so the many Feedback links of one
  // Reviewer do not multiply it. On every instance.
  "reviewer-email-confirmation": { max: 10, windowMs: 3_600_000 },
  // The confirmation emails of every Reviewer of a Project together, on every
  // instance and not configurable: on an Open origin or a Share link anyone
  // becomes a Reviewer, so the per-Reviewer counter alone bounds nothing.
  "reviewer-email-confirmation:project": { max: 100, windowMs: 3_600_000 },
  // Per Stop link, on every instance: opening its page and confirming both
  // count, so a leaked link cannot be hammered.
  "stop-link": { max: 10, windowMs: 3_600_000 },
  // The request budget of an Organization, shared by API v1 and v2. Its
  // ceilings are plan-tiered (see API_REQUEST_BUDGETS); the `max` here is only
  // a fallback and is overridden per request via `overrideMax`.
  "api:read": { max: 1000, windowMs: 3_600_000 },
  "api:write": { max: 300, windowMs: 3_600_000 },
  // The Invite email ceiling of an Organization, a fixed 24-hour window. Its
  // ceilings are plan-tiered (see INVITE_EMAIL_CEILINGS); the `max` here is
  // only a fallback overridden per request via `overrideMax`.
  "invite-email": { max: 20, windowMs: 86_400_000 },
  trpc: { max: 300, windowMs: 60_000 },
  // The tRPC procedures that call Better Auth on the server, which its own
  // limiter never sees. Counted per caller address, with the ceilings its
  // `rateLimit` option gives the same operations over `/api/auth`.
  "auth:sign-in": { max: 5, windowMs: 60_000 },
  "auth:sign-up": { max: 3, windowMs: 60_000 },
  // Asking for a password reset or a verification email.
  "auth:email": { max: 3, windowMs: 60_000 },
  "auth:reset-password": { max: 5, windowMs: 60_000 },
  // Sign-ins to one email address from every address together, so spreading
  // guesses over many addresses does not multiply them.
  "auth:sign-in:email": { max: 10, windowMs: 900_000 },
  // Per User: the procedures a signed-in User confirms their current password
  // in, so a stolen session cannot guess it at the pace of `trpc`.
  "auth:current-password": { max: 3, windowMs: 60_000 },
  // Public Testimonial request procedures, keyed by the request token. A User
  // needs a handful of calls; the ceiling only stops a leaked token being
  // hammered.
  "testimonial-token": { max: 30, windowMs: 3_600_000 },
} as const satisfies Record<string, RateLimitConfig>;

export type RateLimitAction = keyof typeof RATE_LIMITS;

export function rateLimitWindowMs(action: RateLimitAction) {
  return RATE_LIMITS[action].windowMs;
}

/** The ceiling of an action whose `max` no Plan overrides. */
export function rateLimitMax(action: RateLimitAction) {
  return RATE_LIMITS[action].max;
}

/** The `rateLimit` row of one counter. */
export function rateLimitKey(bucketKey: string, action: RateLimitAction) {
  return `v1:${action}:${bucketKey}`;
}

export type RateLimitResult = {
  allowed: boolean;
  /** Effective ceiling applied (after any plan override) */
  limit: number;
  /** Requests left in the current window (0 when blocked) */
  remaining: number;
  /** Epoch ms when the current window expires */
  resetAt: number;
  /** Seconds to wait before retrying (0 when allowed) */
  retryAfterSeconds: number;
};

/**
 * Checks rate limit per bucket key (project id, org id, or user id) for a given
 * action. The increment is atomic: a single conditional upsert decides reset
 * vs. increment vs. block, so concurrent callers (e.g. parallel agent writes)
 * can't both slip past the ceiling. Fixed window anchored at the first request
 * — `lastRequest` stores the window start and only moves on reset.
 *
 * `overrideMax` lets callers supply a per-request ceiling (used for plan-tiered
 * agent limits) while reusing the action's window.
 */
export async function checkRateLimit(
  bucketKey: string,
  action: RateLimitAction,
  overrideMax?: number,
): Promise<RateLimitResult> {
  const { max: defaultMax, windowMs } = RATE_LIMITS[action];
  const max = overrideMax ?? defaultMax;
  const key = rateLimitKey(bucketKey, action);
  const now = Date.now();
  const windowStart = now - windowMs;
  const id = crypto.randomUUID();

  const rows = await prisma.$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${id}, ${key}, 1, ${BigInt(now)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "rateLimit"."lastRequest" < ${BigInt(windowStart)} THEN 1
        ELSE "rateLimit"."count" + 1
      END,
      "lastRequest" = CASE
        WHEN "rateLimit"."lastRequest" < ${BigInt(windowStart)} THEN ${BigInt(now)}
        ELSE "rateLimit"."lastRequest"
      END
    RETURNING "count", "lastRequest";
  `;

  const row = rows[0];
  if (!row) {
    // The upsert always returns the affected row; this is unreachable and only
    // narrows the type. Fail open rather than block a legitimate caller.
    return {
      allowed: true,
      limit: max,
      remaining: max - 1,
      resetAt: now + windowMs,
      retryAfterSeconds: 0,
    };
  }
  const count = Number(row.count);
  const windowAnchor = Number(row.lastRequest);
  const resetAt = windowAnchor + windowMs;
  const allowed = count <= max;

  return {
    allowed,
    limit: max,
    remaining: Math.max(0, max - count),
    resetAt,
    retryAfterSeconds: allowed
      ? 0
      : Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}
