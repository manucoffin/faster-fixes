import { checkFeatureAccess } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

/** Whether the Organization's Plan includes webhooks. */
export async function hasWebhooksFeatureInPlan(organizationId: string) {
  return (await checkFeatureAccess(organizationId, "webhooks", prisma)).allowed;
}

export type HasWebhooksFeatureInPlanOutput = Awaited<
  ReturnType<typeof hasWebhooksFeatureInPlan>
>;
