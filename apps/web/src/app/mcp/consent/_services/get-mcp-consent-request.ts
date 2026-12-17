import { prisma } from "@workspace/db";

import { isMcpConnectionLive } from "@/server/auth/mcp-connection-liveness";
import {
  listHeldPermissionGroups,
  listOfferedPermissionGroups,
  narrowScopesToRole,
} from "@/server/auth/mcp-permission-groups";

/**
 * What the consent page shows, read on the server: the client, the
 * Organization the flow connects and the permission groups the Member's Role
 * and the client's request allow. When the client is already connected to
 * that Organization by a live MCP connection, `currentGroupIds` names the
 * groups it holds now, so the page checks those instead of everything. A
 * Member of several Organizations, or of none, cannot go on until the
 * Organization picker exists.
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

  const organizationId = membership.organization.id;
  const offered = listOfferedPermissionGroups({
    requestedScopes,
    role: membership.role,
  });
  const currentScopes = await readLiveConnectionScopes(
    { userId, clientId, organizationId },
    db,
  );
  const currentGroupIds = currentScopes
    ? listHeldPermissionGroups(
        narrowScopesToRole(currentScopes, membership.role),
      )
        .filter((group) => offered.includes(group))
        .map((group) => group.id)
    : null;

  return {
    kind: "ready" as const,
    clientName: client.name ?? clientId,
    // A client is registered by its metadata document, whose address is its id.
    clientDomain: URL.canParse(clientId) ? new URL(clientId).host : clientId,
    organizationName: membership.organization.name,
    groups: offered.map(({ id, label, requires, scopes }) => ({
      id,
      label,
      requires,
      scopes,
    })),
    currentGroupIds,
  };
}

/**
 * The scopes of the live MCP connection of this Member, client and
 * Organization, `null` when there is none or it is over.
 */
async function readLiveConnectionScopes(
  {
    userId,
    clientId,
    organizationId,
  }: { userId: string; clientId: string; organizationId: string },
  db: typeof prisma,
) {
  const [consent, refreshTokens] = await Promise.all([
    db.oauthConsent.findUnique({
      where: {
        userId_clientId_referenceId: {
          userId,
          clientId,
          referenceId: organizationId,
        },
      },
      select: { scopes: true },
    }),
    db.oauthRefreshToken.findMany({
      where: { userId, clientId, referenceId: organizationId },
      select: { revoked: true, expiresAt: true },
    }),
  ]);
  if (!consent || !isMcpConnectionLive(refreshTokens)) return null;
  return consent.scopes;
}

export type GetMcpConsentRequestOutput = Awaited<
  ReturnType<typeof getMcpConsentRequest>
>;
