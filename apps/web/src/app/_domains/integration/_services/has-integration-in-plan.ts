import { checkFeatureAccess } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";
import type { Tracker } from "./update-status";

/** An Integration a Plan includes or not: every Tracker, and Slack. */
export type PlanGatedIntegration = Tracker | "slack";

/**
 * Whether the Plan of the Organization includes the Integration. Read once
 * where something is sent to or read from the Integration: on a Plan without
 * it, a Project link is kept as it is and nothing goes through it.
 */
export async function hasIntegrationInPlan(
  organizationId: string,
  integration: PlanGatedIntegration,
  db: typeof prisma = prisma,
) {
  const access = await checkFeatureAccess(
    organizationId,
    `${integration}Integration`,
    db,
  );

  return access.allowed;
}

export type HasIntegrationInPlanOutput = Awaited<
  ReturnType<typeof hasIntegrationInPlan>
>;
