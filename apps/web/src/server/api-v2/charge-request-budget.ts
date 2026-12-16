import { defineMiddleware } from "hono/handler";

import type { AuthenticatedApiToken } from "../api-tokens/find-api-token";
import {
  type ApiRequestKind,
  chargeApiRequestBudget,
} from "../rate-limit/api-request-budget";
import type { RateLimitResult } from "../rate-limit/check-rate-limit";
import type { ApiV2Env } from "./create-api-v2-app";
import { problemResponse } from "./problem";

export const RATE_LIMIT_HEADERS = {
  limit: "X-RateLimit-Limit",
  remaining: "X-RateLimit-Remaining",
  reset: "X-RateLimit-Reset",
} as const;

function rateLimitHeaders(result: RateLimitResult) {
  return {
    [RATE_LIMIT_HEADERS.limit]: String(result.limit),
    [RATE_LIMIT_HEADERS.remaining]: String(result.remaining),
    [RATE_LIMIT_HEADERS.reset]: String(Math.floor(result.resetAt / 1000)),
  };
}

/** Why a request past the budget is refused, and when to retry. */
export function requestBudgetRefusal(
  result: RateLimitResult,
  kind: ApiRequestKind,
) {
  const resetsAt = new Date(result.resetAt).toISOString();
  return `The Organization has used its ${result.limit} ${kind}s for this hour. Retry after ${result.retryAfterSeconds} seconds, when the window resets at ${resetsAt}.`;
}

/**
 * Charges an authenticated request to the Organization's request budget,
 * shared with v1 (ADR-0007): a `GET` is a read, any other method a write. The
 * counter it was charged to is published on the response, whatever its
 * status; past the budget the request is refused with a `429`. Off the cloud
 * nothing is charged and no header is sent.
 */
export const chargeRequestBudget = defineMiddleware<ApiV2Env>(
  async (c, next) => {
    // Unset on a request that needs no token (the document, an unknown
    // route), though the app's env types it as always set for the handlers.
    const apiToken = c.get("apiToken") as AuthenticatedApiToken | undefined;
    if (!apiToken) return next();

    const kind =
      c.req.method === "GET" || c.req.method === "HEAD" ? "read" : "write";
    const result = await chargeApiRequestBudget(apiToken.organizationId, kind);
    if (!result) return next();

    if (!result.allowed) {
      return problemResponse({
        status: 429,
        code: "rate_limited",
        detail: requestBudgetRefusal(result, kind),
        extensions: { retry_after: result.retryAfterSeconds },
        requestId: c.get("requestId"),
        headers: {
          ...rateLimitHeaders(result),
          "Retry-After": String(result.retryAfterSeconds),
        },
      });
    }

    await next();
    for (const [name, value] of Object.entries(rateLimitHeaders(result))) {
      c.res.headers.set(name, value);
    }
  },
);
