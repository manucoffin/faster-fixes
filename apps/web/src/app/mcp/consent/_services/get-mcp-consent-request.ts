import { prisma } from "@workspace/db";

import { listOfferedPermissionGroups } from "@/server/auth/mcp-permission-groups";

/**
 * What the consent page shows, read on the server: the client, the
 * Organization the flow connects and the permission groups the Member's Role
 * and the client's request allow. A Member of several Organizations, or of
 * none, cannot go on until the Organization picker exists.
 */
export async function getMcpConsentRequest(
  {
    userId,
    clientId,
    requestedScopes,
  }: { userId: string; clientId: string; requestedScopes: string[] },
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
    }),
  ]);
  if (!client) return { kind: "unknown-client" as const };

  const [membership] = memberships;
  if (memberships.length === 0 || !membership) {
    return { kind: "no-organization" as const };
  }
  if (memberships.length > 1) {
    return { kind: "several-organizations" as const };
  }

  return {
    kind: "ready" as const,
    clientName: client.name ?? clientId,
    // A client is registered by its metadata document, whose address is its id.
    clientDomain: URL.canParse(clientId) ? new URL(clientId).host : clientId,
    organizationName: membership.organization.name,
    groups: listOfferedPermissionGroups({
      requestedScopes,
      role: membership.role,
    }).map(({ id, label, requires, scopes }) => ({
      id,
      label,
      requires,
      scopes,
    })),
  };
}

export type GetMcpConsentRequestOutput = Awaited<
  ReturnType<typeof getMcpConsentRequest>
>;
