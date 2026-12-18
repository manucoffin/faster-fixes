import { resolveOrganizationPlan } from "@/server/auth/subscription";
import { isCloud } from "@/utils/environment/env";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

/** A ceiling's figures, `limit` being `null` where the Plan has none. */
function ceiling(limit: number, used: number) {
  return { limit: Number.isFinite(limit) ? limit : null, used };
}

/**
 * The Organization with its Plan and the Plan's ceilings, each with what is
 * used: the Projects and the Members, and the Open origins a Project may
 * hold, which has no `used` since it applies to each Project. Off the cloud
 * no ceiling applies, so every `limit` is `null`.
 */
export async function getOrganizationCeilings(
  organizationId: string,
  db: typeof prisma = prisma,
) {
  const [organization, plan, projects, members] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true },
    }),
    resolveOrganizationPlan(organizationId, db),
    db.project.count({ where: { organizationId } }),
    db.member.count({ where: { organizationId } }),
  ]);
  if (!organization) throw new NotFoundError("Organization not found");

  return {
    id: organization.id,
    name: organization.name,
    planName: plan.planName,
    projects: ceiling(plan.limits.projects, projects),
    members: ceiling(plan.limits.seats, members),
    // The self-hosted plan reports Agency, whose ceiling is a cloud one.
    openOriginsPerProject: {
      limit: isCloud() ? plan.limits.openOriginsPerProject : null,
    },
  };
}

export type GetOrganizationCeilingsOutput = Awaited<
  ReturnType<typeof getOrganizationCeilings>
>;
