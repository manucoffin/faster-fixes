import { prisma } from "@workspace/db";

/**
 * What the Organization picker shows: the client, the Member's Organizations
 * with their Role, and the one preselected. That is the one already picked for this
 * flow when the Member came back with "Change", else the dashboard's active
 * Organization, else the first.
 */
export async function getMcpOrganizationChoices(
  {
    userId,
    clientId,
    pickedOrganizationId,
    activeOrganizationId,
  }: {
    userId: string;
    clientId: string;
    pickedOrganizationId: string | null;
    activeOrganizationId: string | null;
  },
  db: typeof prisma = prisma,
) {
  const [client, memberships] = await Promise.all([
    db.oauthClient.findUnique({
      where: { clientId },
      select: { name: true },
    }),
    db.member.findMany({
      where: { userId },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
      orderBy: { organization: { name: "asc" } },
    }),
  ]);
  if (!client) return { kind: "unknown-client" as const };

  const organizations = memberships.map(({ role, organization }) => ({
    id: organization.id,
    name: organization.name,
    role,
  }));
  const isMemberOf = (id: string | null) =>
    organizations.some((organization) => organization.id === id);

  const preselectedId =
    [pickedOrganizationId, activeOrganizationId].find(isMemberOf) ??
    organizations[0]?.id;

  if (!preselectedId) return { kind: "no-organization" as const };
  return {
    kind: "ready" as const,
    clientName: client.name ?? clientId,
    organizations,
    preselectedId,
  };
}

export type GetMcpOrganizationChoicesOutput = Awaited<
  ReturnType<typeof getMcpOrganizationChoices>
>;
