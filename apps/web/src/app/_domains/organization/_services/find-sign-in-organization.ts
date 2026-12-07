import { prisma } from "@workspace/db";

/**
 * The Organization a new session opens on: the first one the User joined that
 * has a Project. Their own comes first, as it is created at sign-up, unless an
 * invitation let them skip the Project setup and left it empty.
 */
export async function findSignInOrganization(
  { userId }: { userId: string },
  db: typeof prisma = prisma,
) {
  const memberships = await db.member.findMany({
    where: { userId },
    select: {
      organization: {
        select: { id: true, _count: { select: { projects: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const organizations = memberships.map(({ organization }) => organization);
  const organization =
    organizations.find(({ _count }) => _count.projects > 0) ?? organizations[0];

  return organization ? { id: organization.id } : null;
}

export type FindSignInOrganizationOutput = Awaited<
  ReturnType<typeof findSignInOrganization>
>;
