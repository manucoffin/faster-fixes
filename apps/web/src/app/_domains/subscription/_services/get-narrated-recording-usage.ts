import {
  getNarratedRecordingAllowance,
  resolveOrganizationPlan,
} from "@/server/auth/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import type { SubscriptionPlanName } from "../_helpers/subscription-plans";
import type { GetNarratedRecordingUsageInput } from "./get-narrated-recording-usage.schema";

export type NarratedRecordingUsage = {
  plan: SubscriptionPlanName;
  /** `total` on the free Plan, `month` on a paid one. */
  basis: "total" | "month";
  used: number;
  limit: number;
  reached: boolean;
  /** Null on the free Plan, whose total never starts again. */
  startsAgainAt: Date | null;
  maxDurationSeconds: number;
};

/**
 * The Organization's narrated Recording allowance, for the billing counter and
 * the inbox banner. A self-hosted instance counts nothing, so it answers
 * `isCloud: false` alone.
 */
export async function getNarratedRecordingUsage(
  {
    organizationId,
    userId,
  }: GetNarratedRecordingUsageInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<({ isCloud: true } & NarratedRecordingUsage) | { isCloud: false }> {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  if (!isCloud()) {
    return { isCloud: false };
  }

  const [{ planName }, allowance] = await Promise.all([
    resolveOrganizationPlan(organizationId, db),
    getNarratedRecordingAllowance(organizationId, db),
  ]);
  const { count } = allowance;

  // Unreachable on the cloud, where the allowance always counts.
  if (!count) {
    return { isCloud: false };
  }

  return {
    isCloud: true,
    plan: planName,
    basis: count.basis,
    used: count.used,
    limit: count.limit,
    reached: !allowance.allowed,
    startsAgainAt: count.basis === "month" ? count.monthStartsAgainAt : null,
    maxDurationSeconds: allowance.maxDurationSeconds,
  };
}

export type GetNarratedRecordingUsageOutput = Awaited<
  ReturnType<typeof getNarratedRecordingUsage>
>;
