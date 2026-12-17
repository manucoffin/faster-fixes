import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

/**
 * Ends every MCP connection a Member holds in one Organization, on every
 * machine: their consents and their refresh tokens. Called when the Member
 * leaves or is removed. The check at each call already refuses these
 * connections; deleting them is what stops a later invitation from reviving
 * them.
 *
 * Run it in the transaction that deletes the membership, so neither goes
 * without the other.
 */
export async function endMemberMcpConnections(
  { userId, organizationId }: { userId: string; organizationId: string },
  db: Pick<
    Prisma.TransactionClient,
    "oauthConsent" | "oauthRefreshToken"
  > = prisma,
) {
  const where = { userId, referenceId: organizationId };
  // The access tokens issued from a refresh token go with it, by cascade.
  await db.oauthConsent.deleteMany({ where });
  await db.oauthRefreshToken.deleteMany({ where });
}
