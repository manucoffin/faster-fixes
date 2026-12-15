import {
  EMAIL_CEILINGS,
  getEmailCeilingPeriod,
} from "@/app/_domains/subscription";
import { isCloud } from "@/utils/environment/env";
import type { PrismaClient } from "@workspace/db/types";
import { resolveOrganizationPlan } from "./resolve-organization-plan";

export type EmailCeiling = {
  /** Whether the Organization may hand one more email for a Reviewer to the mailer now. */
  allowed: boolean;
  /** `null` where there is no ceiling: off the cloud. */
  limit: number | null;
  used: number;
  /** When the period ends and the count starts again, `null` off the cloud. */
  resetsAt: Date | null;
};

/**
 * The Organization's Email ceiling and its use in the current period. Every
 * sender of an email to a Reviewer asks it first, and the composer line and the
 * settings read the same answer. An Organization's override, set by an
 * instance administrator, is the limit wherever it is shown. Reaching the ceiling stops the emails and
 * never refuses the request that would have sent one.
 */
export async function getEmailCeiling(
  organizationId: string,
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<EmailCeiling> {
  if (!isCloud()) {
    return { allowed: true, limit: null, used: 0, resetsAt: null };
  }

  const { planName, isFreePlan, subscription } = await resolveOrganizationPlan(
    organizationId,
    prisma,
  );
  const period = getEmailCeilingPeriod({
    // A paid Plan always resolves from a Subscription row.
    subscription: isFreePlan ? null : subscription,
    now,
  });
  const [used, organization] = await Promise.all([
    prisma.emailCeilingUnit.count({
      where: { organizationId, createdAt: { gte: period.startedAt } },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { emailCeilingOverride: true },
    }),
  ]);
  // An instance administrator's override replaces the Plan's level, upward or
  // downward, and outlives a Plan change.
  const limit = organization?.emailCeilingOverride ?? EMAIL_CEILINGS[planName];

  return {
    allowed: used < limit,
    limit,
    used,
    resetsAt: period.resetsAt,
  };
}
