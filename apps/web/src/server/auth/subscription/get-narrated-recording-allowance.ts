import { NARRATED_RECORDING_MAX_DURATION_SECONDS } from "@/app/_domains/feedback";
import { getNarratedRecordingMonth } from "@/app/_domains/subscription";
import { isCloud } from "@/utils/environment/env";
import type { PrismaClient } from "@workspace/db/types";
import { resolveOrganizationPlan } from "./resolve-organization-plan";

export type NarratedRecordingCount =
  // Free: the narrated Recordings that exist, so removing one frees a place.
  | { basis: "total"; used: number; limit: number }
  // Paid: those created in the current month of the billing period, which a
  // removal never gives back.
  | {
      basis: "month";
      used: number;
      limit: number;
      monthStartedAt: Date;
      monthStartsAgainAt: Date;
    };

export type NarratedRecordingAllowance = {
  /** Whether one more narrated Recording may be added. */
  allowed: boolean;
  maxDurationSeconds: number;
  /** Null where nothing is counted: off the cloud. */
  count: NarratedRecordingCount | null;
};

/**
 * What an Organization may do with narrated Recordings. The Widget config, the
 * upload route, the usage counter and the inbox banner all read this answer,
 * so they never disagree. The Plan resolves as for every other limit: trial
 * and cancelled within the paid period grant the Plan, any other state falls
 * to the free rule.
 */
export async function getNarratedRecordingAllowance(
  organizationId: string,
  prisma: PrismaClient,
): Promise<NarratedRecordingAllowance> {
  if (!isCloud()) {
    return {
      allowed: true,
      maxDurationSeconds: NARRATED_RECORDING_MAX_DURATION_SECONDS,
      count: null,
    };
  }

  const { limits, isFreePlan, subscription } = await resolveOrganizationPlan(
    organizationId,
    prisma,
  );
  const maxDurationSeconds = limits.narratedRecordingMaxDurationSeconds;
  const limit = limits.narratedRecordings;

  // A paid Plan always resolves from a Subscription row.
  if (!isFreePlan && subscription) {
    const month = getNarratedRecordingMonth({
      periodStart: subscription.periodStart,
      createdAt: subscription.createdAt,
      now: new Date(),
    });
    // Usage records outlive their Feedback, so a removal gives nothing back.
    const used = await prisma.narratedRecordingUsage.count({
      where: { organizationId, createdAt: { gte: month.startedAt } },
    });

    return {
      allowed: used < limit,
      maxDurationSeconds,
      count: {
        basis: "month",
        used,
        limit,
        monthStartedAt: month.startedAt,
        monthStartsAgainAt: month.startsAgainAt,
      },
    };
  }

  const used = await prisma.feedback.count({
    where: existingNarratedRecordingWhere(organizationId),
  });

  return {
    allowed: used < limit,
    maxDurationSeconds,
    count: { basis: "total", used, limit },
  };
}

// The one statement of "a Feedback of this Organization with a narrated
// Recording that has not been removed": removing a Recording clears its
// `recordingId`, while `recordingForm` stays.
function existingNarratedRecordingWhere(organizationId: string) {
  return {
    project: { organizationId },
    recordingForm: "narrated",
    recordingId: { not: null },
  };
}
