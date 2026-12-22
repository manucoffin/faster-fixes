import { prisma } from "@workspace/db";

import type { McpConnectionStore } from "./mcp-connection-store";

/** The MCP connection store on the app's database. */
export const prismaMcpConnectionStore: McpConnectionStore = {
  async findConnection({ userId, clientId, organizationId }) {
    const consent = await prisma.oauthConsent.findUnique({
      where: {
        userId_clientId_referenceId: {
          userId,
          clientId,
          referenceId: organizationId,
        },
      },
      select: {
        id: true,
        createdAt: true,
        scopes: true,
        client: { select: { name: true } },
        user: { select: { banned: true, banExpires: true } },
      },
    });
    if (!consent) return null;

    const [membership, projects] = await Promise.all([
      prisma.member.findFirst({
        where: { userId, organizationId },
        select: { role: true },
      }),
      prisma.project.findMany({
        where: { organizationId },
        select: { id: true, publicId: true },
      }),
    ]);

    return {
      consentId: consent.id,
      createdAt: consent.createdAt,
      scopes: consent.scopes,
      clientName: consent.client.name,
      role: membership?.role ?? null,
      user: consent.user
        ? {
            banned: consent.user.banned ?? false,
            banExpires: consent.user.banExpires,
          }
        : null,
      projects,
    };
  },

  async recordLastUse(consentId, at) {
    await prisma.oauthConsent.update({
      where: { id: consentId },
      data: { lastUsedAt: at },
    });
  },

  async endConnection({ userId, clientId, organizationId }) {
    const where = { userId, clientId, referenceId: organizationId };
    // The access tokens issued from a refresh token go with it, by cascade.
    await prisma.$transaction([
      prisma.oauthConsent.deleteMany({ where }),
      prisma.oauthRefreshToken.deleteMany({ where }),
    ]);
  },
};
