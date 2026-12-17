import { isMcpConnectionLive } from "@/server/auth/mcp-connection-liveness";
import { prisma as defaultPrisma } from "@workspace/db";

type McpConnectionClient = Pick<
  typeof defaultPrisma,
  | "oauthConsent"
  | "oauthRefreshToken"
  | "member"
  | "organization"
  | "$transaction"
>;

/** A client may not have exchanged its code yet within this margin. */
const CONSENT_GRACE_MS = 60 * 60 * 1000;

/**
 * Deletes the MCP connections that are over, those whose Member or
 * Organization is gone, and the expired refresh tokens, which pile up at each
 * refresh. Each connection goes with its refresh tokens, in one transaction.
 *
 * A consent given in the last hour with no refresh token yet is kept: its
 * client may still be exchanging its code. Dates are compared here, not in
 * SQL, since the columns hold UTC with no time zone.
 */
export async function purgeMcpConnections({
  prisma = defaultPrisma,
  now = () => new Date(),
}: Partial<{ prisma: McpConnectionClient; now: () => Date }> = {}) {
  const at = now();

  const [consents, refreshTokens] = await Promise.all([
    prisma.oauthConsent.findMany({
      select: {
        id: true,
        userId: true,
        clientId: true,
        referenceId: true,
        createdAt: true,
      },
    }),
    prisma.oauthRefreshToken.findMany({
      select: {
        id: true,
        userId: true,
        clientId: true,
        referenceId: true,
        revoked: true,
        expiresAt: true,
      },
    }),
  ]);

  const organizationIds = [
    ...new Set(consents.flatMap(({ referenceId }) => referenceId ?? [])),
  ];
  const [organizations, members] = await Promise.all([
    prisma.organization.findMany({
      where: { id: { in: organizationIds } },
      select: { id: true },
    }),
    prisma.member.findMany({
      where: { organizationId: { in: organizationIds } },
      select: { userId: true, organizationId: true },
    }),
  ]);
  const liveOrganizationIds = new Set(organizations.map(({ id }) => id));
  const memberships = new Set(
    members.map(({ userId, organizationId }) => `${userId}:${organizationId}`),
  );

  const ended = consents.filter((consent) => {
    const { userId, clientId, referenceId } = consent;
    if (!userId || !referenceId) return true;
    if (!liveOrganizationIds.has(referenceId)) return true;
    if (!memberships.has(`${userId}:${referenceId}`)) return true;

    const isRecent =
      at.getTime() - consent.createdAt.getTime() < CONSENT_GRACE_MS;
    if (isRecent) return false;

    return !isMcpConnectionLive(
      refreshTokens.filter(
        (token) =>
          token.userId === userId &&
          token.clientId === clientId &&
          token.referenceId === referenceId,
      ),
      at,
    );
  });

  for (const { id, userId, clientId, referenceId } of ended) {
    // The access tokens issued from a refresh token go with it, by cascade.
    await prisma.$transaction([
      prisma.oauthConsent.deleteMany({ where: { id } }),
      ...(userId
        ? [
            prisma.oauthRefreshToken.deleteMany({
              where: { userId, clientId, referenceId },
            }),
          ]
        : []),
    ]);
  }

  const expiredRefreshTokenIds = refreshTokens
    .filter((token) => token.expiresAt.getTime() <= at.getTime())
    .map(({ id }) => id);
  const { count: deletedRefreshTokens } =
    await prisma.oauthRefreshToken.deleteMany({
      where: { id: { in: expiredRefreshTokenIds } },
    });

  return {
    deletedMcpConnections: ended.length,
    deletedExpiredRefreshTokens: deletedRefreshTokens,
  };
}
