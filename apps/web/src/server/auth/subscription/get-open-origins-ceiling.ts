import type { Prisma } from "@workspace/db/types";

import { isCloud } from "@/utils/environment/env";

import { resolveOrganizationPlan } from "./resolve-organization-plan";

/**
 * The most Open origins a Project of the Organization may hold: `0` on Free,
 * where they are not included, and `null` on a self-hosted instance, which
 * has no ceiling.
 */
export async function getOpenOriginsCeiling(
  organizationId: string,
  prisma: Prisma.TransactionClient,
): Promise<number | null> {
  // The self-hosted plan reports Agency, whose ceiling is a cloud one.
  if (!isCloud()) return null;
  const plan = await resolveOrganizationPlan(organizationId, prisma);
  return plan.limits.openOriginsPerProject;
}
