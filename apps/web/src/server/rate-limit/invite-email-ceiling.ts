import "server-only";

import {
  INVITE_EMAIL_CEILINGS,
  type SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { resolveOrganizationPlan } from "@/server/auth/subscription";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";

import {
  checkRateLimit,
  type RateLimitResult,
  rateLimitKey,
  rateLimitWindowMs,
} from "./check-rate-limit";
import {
  type RateLimitCounter,
  readRateLimitCounter,
} from "./read-rate-limit-counter";

/**
 * Charges one Invite email to the Organization's Invite email ceiling, a fixed
 * 24-hour window shared by the dashboard and the API. `allowed: false` means
 * the email must not leave. `null` off the cloud: a self-hosted instance has
 * no ceiling, so nothing is counted and nothing refused.
 */
export async function chargeInviteEmailCeiling(
  organizationId: string,
): Promise<RateLimitResult | null> {
  if (!isCloud()) return null;

  const { planName } = await resolveOrganizationPlan(organizationId, prisma);
  return checkRateLimit(
    organizationId,
    "invite-email",
    INVITE_EMAIL_CEILINGS[planName],
  );
}

/**
 * Reads the Organization's Invite email ceiling without charging it.
 * `planName` is the Plan the caller already resolved.
 */
export async function getInviteEmailCeiling(
  organizationId: string,
  planName: SubscriptionPlanName,
  db: Pick<typeof prisma, "rateLimit"> = prisma,
  now: Date = new Date(),
): Promise<RateLimitCounter> {
  if (!isCloud()) return { limit: null, used: 0, resetsAt: null };

  const row = await db.rateLimit.findUnique({
    where: { key: rateLimitKey(organizationId, "invite-email") },
    select: { count: true, lastRequest: true },
  });

  return readRateLimitCounter(
    row ?? undefined,
    INVITE_EMAIL_CEILINGS[planName],
    rateLimitWindowMs("invite-email"),
    now,
  );
}
