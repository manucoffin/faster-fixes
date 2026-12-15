import "server-only";

import {
  API_REQUEST_BUDGETS,
  type SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { resolveOrganizationPlan } from "@/server/auth/subscription";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";

import {
  checkRateLimit,
  type RateLimitAction,
  type RateLimitResult,
  rateLimitKey,
  rateLimitWindowMs,
} from "./check-rate-limit";

/** Which of the Organization's two counters a request is charged to. */
export type ApiRequestKind = "read" | "write";

const ACTION_BY_KIND = {
  read: "api:read",
  write: "api:write",
} as const satisfies Record<ApiRequestKind, RateLimitAction>;

/**
 * Charges one request to the Organization's request budget, shared by API v1
 * and v2 and by every token (ADR-0007). `null` off the cloud: a self-hosted
 * instance has no budget, so nothing is counted and nothing refused.
 */
export async function chargeApiRequestBudget(
  organizationId: string,
  kind: ApiRequestKind,
): Promise<RateLimitResult | null> {
  if (!isCloud()) return null;

  const plan = await resolveOrganizationPlan(organizationId, prisma);
  const budget = API_REQUEST_BUDGETS[plan.planName];
  return checkRateLimit(
    organizationId,
    ACTION_BY_KIND[kind],
    kind === "write" ? budget.writes : budget.reads,
  );
}

export type ApiRequestCounter = {
  /** `null` where there is no ceiling, so always on a self-hosted instance. */
  limit: number | null;
  used: number;
  /** `null` when no request opened the current window yet. */
  resetsAt: Date | null;
};

/**
 * Reads both counters of the Organization's request budget without charging
 * either. `planName` is the Plan the caller already resolved.
 */
export async function getApiRequestBudget(
  organizationId: string,
  planName: SubscriptionPlanName,
  now: Date = new Date(),
): Promise<Record<"reads" | "writes", ApiRequestCounter>> {
  if (!isCloud()) {
    const none = { limit: null, used: 0, resetsAt: null };
    return { reads: none, writes: none };
  }

  const keys = {
    read: rateLimitKey(organizationId, ACTION_BY_KIND.read),
    write: rateLimitKey(organizationId, ACTION_BY_KIND.write),
  };
  const rows = await prisma.rateLimit.findMany({
    where: { key: { in: [keys.read, keys.write] } },
    select: { key: true, count: true, lastRequest: true },
  });
  const budget = API_REQUEST_BUDGETS[planName];

  const counter = (kind: ApiRequestKind, limit: number) => {
    const row = rows.find(({ key }) => key === keys[kind]);
    const resetsAt = row
      ? Number(row.lastRequest) + rateLimitWindowMs(ACTION_BY_KIND[kind])
      : null;
    // A window past its end is reset by the next request, so nothing is used.
    if (!row || resetsAt === null || resetsAt <= now.getTime()) {
      return { limit, used: 0, resetsAt: null };
    }
    // Refused requests keep counting; `used` never reads past the ceiling.
    return {
      limit,
      used: Math.min(row.count, limit),
      resetsAt: new Date(resetsAt),
    };
  };

  return {
    reads: counter("read", budget.reads),
    writes: counter("write", budget.writes),
  };
}
