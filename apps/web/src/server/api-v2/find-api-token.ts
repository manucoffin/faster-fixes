import { createHash, timingSafeEqual } from "node:crypto";

import { prisma } from "@workspace/db";

/**
 * The API token an `Authorization: Bearer` header carries, `null` when the
 * header is absent, malformed, unknown or revoked. The token is looked up by
 * its hash whatever its prefix, so `ff_agent_` and `ff_api_` tokens both
 * authenticate.
 */
export async function findApiToken(authorization: string | undefined) {
  const rawToken = authorization?.match(/^Bearer\s+(\S+)$/)?.[1];
  if (!rawToken) return null;

  const computedHash = createHash("sha256").update(rawToken).digest("hex");
  const apiToken = await prisma.agentToken.findFirst({
    where: { tokenHash: computedHash, isActive: true, revokedAt: null },
    select: {
      id: true,
      name: true,
      scopes: true,
      tokenHash: true,
      organizationId: true,
      createdAt: true,
    },
  });
  if (!apiToken) return null;

  // Defense in depth, as on v1: the lookup already matched on the hash.
  const stored = Buffer.from(apiToken.tokenHash, "hex");
  const computed = Buffer.from(computedHash, "hex");
  if (stored.length !== computed.length || !timingSafeEqual(stored, computed)) {
    return null;
  }

  return apiToken;
}

export type FindApiTokenOutput = Awaited<ReturnType<typeof findApiToken>>;

/** The same token, narrowed to the authenticated case. */
export type AuthenticatedApiToken = NonNullable<FindApiTokenOutput>;
