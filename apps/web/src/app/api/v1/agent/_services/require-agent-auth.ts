import { AGENT_API_RATE_LIMITS } from "@/app/_domains/subscription";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { resolveOrganizationPlan } from "@/server/auth/subscription";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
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

type AgentRateLimitKey = "agent:read" | "agent:write";

/**
 * Authenticates an agent request, checks scope, and applies rate limiting.
 * Returns the resolved token on success, its `projects` being the Projects its
 * coverage reaches, which every v1 service filters by, or a `NextResponse` to short-circuit
 * the handler with the appropriate error.
 *
 * The one agent API service allowed to return a response: its 401, 403 and 429
 * carry headers and extra body fields a `DomainError` cannot express.
 *
 * The rate limit is an abuse backstop, not authorization (see docs/adr/0007):
 * keyed per organization (not per token — minting tokens must not multiply the
 * budget), tiered by plan, and skipped entirely off cloud (self-hosted runs on
 * the operator's own infra).
 */
export async function requireAgentAuth(
  authHeader: string | null,
  scope: ApiTokenScope,
  rateLimitKey: AgentRateLimitKey,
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

  if (isCloud()) {
    const plan = await resolveOrganizationPlan(
      agentToken.organizationId,
      prisma,
    );
    const kind = rateLimitKey === "agent:write" ? "write" : "read";
    const max = AGENT_API_RATE_LIMITS[plan.planName][kind];

    const result = await checkRateLimit(
      agentToken.organizationId,
      rateLimitKey,
      max,
    );

    if (!result.allowed) {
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
  }

  return agentToken;
}
