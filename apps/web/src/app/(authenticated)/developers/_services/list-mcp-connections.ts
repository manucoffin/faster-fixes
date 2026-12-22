import { ForbiddenError } from "@/server/errors/domain-errors";
import { isMcpConnectionLive } from "@/server/auth/mcp-connection-liveness";
import {
  listHeldPermissionGroups,
  narrowScopesToRole,
} from "@/server/auth/mcp-permission-groups";
import { prisma } from "@workspace/db";
import type { ListMcpConnectionsInput } from "./list-mcp-connections.schema";

/**
 * The live MCP connections of the Organization a Member may see: their own,
 * or every one for an `owner` or `admin`, their own first. One row per
 * Member, client and Organization, whatever the number of machines.
 */
export async function listMcpConnections(
  { organizationId, userId }: ListMcpConnectionsInput & { userId: string },
  db: typeof prisma = prisma,
  now: Date = new Date(),
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { role: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const seesEveryMember =
    membership.role === "owner" || membership.role === "admin";
  const ofVisibleMembers = {
    referenceId: organizationId,
    ...(seesEveryMember ? {} : { userId }),
  };

  const [consents, refreshTokens, members] = await Promise.all([
    db.oauthConsent.findMany({
      where: ofVisibleMembers,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userId: true,
        clientId: true,
        scopes: true,
        createdAt: true,
        lastUsedAt: true,
        client: { select: { name: true } },
        user: { select: { name: true } },
      },
    }),
    db.oauthRefreshToken.findMany({
      where: ofVisibleMembers,
      select: { userId: true, clientId: true, revoked: true, expiresAt: true },
    }),
    db.member.findMany({
      where: { organizationId },
      select: { userId: true, role: true },
    }),
  ]);

  const roleByUserId = new Map(
    members.map((member) => [member.userId, member.role]),
  );

  const connections = consents.flatMap((consent) => {
    const role = consent.userId ? roleByUserId.get(consent.userId) : undefined;
    const isLive = isMcpConnectionLive(
      refreshTokens.filter(
        (token) =>
          token.userId === consent.userId &&
          token.clientId === consent.clientId,
      ),
      now,
    );
    // A connection whose Member left is refused at each call: not listed.
    if (!role || !isLive) return [];

    return [
      {
        id: consent.id,
        clientName: consent.client.name ?? consent.clientId,
        memberName: consent.user?.name ?? null,
        isOwn: consent.userId === userId,
        groups: listHeldPermissionGroups(
          narrowScopesToRole(consent.scopes, role),
        ).map(({ id, label }) => ({ id, label })),
        lastUsedAt: consent.lastUsedAt,
        connectedAt: consent.createdAt,
      },
    ];
  });

  // Stable: within each half, the most recent first connection comes first.
  return connections.sort((a, b) => Number(b.isOwn) - Number(a.isOwn));
}

export type ListMcpConnectionsOutput = Awaited<
  ReturnType<typeof listMcpConnections>
>;
