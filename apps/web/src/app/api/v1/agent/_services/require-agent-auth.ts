import {
  type ApiRequestKind,
  chargeApiRequestBudget,
} from "@/server/rate-limit/api-request-budget";
import type { NextResponse } from "next/server";
import {
  type AuthenticatedApiToken,
  findApiToken,
} from "@/server/api-tokens/find-api-token";
import {
  type ApiTokenScope,
  hasApiTokenScope,
} from "@/server/api-tokens/has-api-token-scope";
import { agentError } from "../_helpers/agent-error";
import { updateAgentTokenLastV1Call } from "./update-agent-token-last-v1-call";

/**
 * Authenticates an agent request, checks scope, and applies rate limiting.
 * Returns the resolved token on success, its `projects` being the Projects its
 * coverage reaches, which every v1 service filters by, or a `NextResponse` to short-circuit
 * the handler with the appropriate error.
 *
 * The one agent API service allowed to return a response: its 401, 403 and 429
 * carry headers and extra body fields a `DomainError` cannot express.
 *
 * The rate limit is the Organization's request budget, shared with API v2: an
 * abuse backstop, not authorization (see docs/adr/0007), keyed per
 * Organization, tiered by Plan, and skipped entirely off cloud.
 */
export async function requireAgentAuth(
  authHeader: string | null,
  scope: ApiTokenScope,
  kind: ApiRequestKind,
): Promise<AuthenticatedApiToken | NextResponse> {
  const agentToken = await findApiToken(authHeader);
  if (!agentToken) {
    return agentError("Unauthorized", "UNAUTHORIZED", 401);
  }

  // Not awaited: the stamp is usage telemetry, and a slow or failing write on
  // it must not slow down or fail the request it describes. Recorded before
  // the scope and budget checks, so a 403 or a 429 counts as a v1 call too.
  updateAgentTokenLastV1Call(agentToken.id).catch(() => {});

  if (!hasApiTokenScope(agentToken.scopes, scope)) {
    return agentError("Insufficient permissions", "FORBIDDEN", 403);
  }

  const result = await chargeApiRequestBudget(agentToken.organizationId, kind);
  if (result && !result.allowed) {
    const resetIso = new Date(result.resetAt).toISOString();
    return agentError(
      `Rate limit exceeded. 0 of ${result.limit} ${kind} operations remaining this hour. Retry after ${result.retryAfterSeconds} seconds (window resets at ${resetIso}).`,
      "RATE_LIMITED",
      429,
      {
        headers: {
          "Retry-After": String(result.retryAfterSeconds),
          "X-RateLimit-Limit": String(result.limit),
          "X-RateLimit-Remaining": String(result.remaining),
          "X-RateLimit-Reset": String(Math.floor(result.resetAt / 1000)),
        },
        extra: {
          limit: result.limit,
          remaining: result.remaining,
          retryAfterSeconds: result.retryAfterSeconds,
          resetAt: resetIso,
        },
      },
    );
  }

  return agentToken;
}
