import { SubscriptionStatus } from "@/app/_domains/subscription";
import { prisma } from "@workspace/db";

import { listOrganizationFiles } from "./list-organization-files";

// The statuses Stripe no longer bills, as Better Auth's Stripe plugin reads
// them when it refuses to delete an Organization.
const ENDED_SUBSCRIPTION_STATUSES = [
  SubscriptionStatus.Canceled,
  SubscriptionStatus.Incomplete,
  SubscriptionStatus.IncompleteExpired,
];

/**
 * The Organizations a User's deletion would leave without a Member, each with
 * its stored files. Read before the User is deleted, which drops the Member
 * rows that tell them apart, and handed to `deleteMemberlessOrganizations`
 * once the User is gone.
 */
export async function listSoleMemberOrganizations(
  { userId }: { userId: string },
  db: typeof prisma = prisma,
) {
  const organizations = await db.organization.findMany({
    where: { members: { some: { userId }, every: { userId } } },
    select: { id: true },
  });
  if (organizations.length === 0) return [];

  // An Organization still billed is kept, as its own deletion is refused:
  // deleting it would drop the only record of a Subscription Stripe charges.
  const billed = await db.subscription.findMany({
    where: {
      referenceId: { in: organizations.map(({ id }) => id) },
      status: { notIn: ENDED_SUBSCRIPTION_STATUSES },
    },
    select: { referenceId: true },
  });
  const billedIds = new Set(billed.map(({ referenceId }) => referenceId));

  const soleMemberOrganizations = [];
  for (const { id } of organizations) {
    if (billedIds.has(id)) continue;
    soleMemberOrganizations.push({
      id,
      files: await listOrganizationFiles({ organizationId: id }, db),
    });
  }
  return soleMemberOrganizations;
}

export type ListSoleMemberOrganizationsOutput = Awaited<
  ReturnType<typeof listSoleMemberOrganizations>
>;
