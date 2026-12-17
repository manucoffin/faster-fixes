import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import type { McpConnectionStore } from "@/server/api-v2/mcp/mcp-connection-store";
import { prismaMcpConnectionStore } from "@/server/api-v2/mcp/prisma-mcp-connection-store";
import { prisma } from "@workspace/db";
import type { EndMcpConnectionInput } from "./end-mcp-connection.schema";

/**
 * Ends an MCP connection on every machine: the client's next call answers
 * `401`, its refresh is refused, and its next sign-in is a first connection.
 * A Member ends their own; an `owner` or `admin` ends any of their
 * Organization.
 */
export async function endMcpConnection(
  {
    organizationId,
    connectionId,
    userId,
  }: EndMcpConnectionInput & { userId: string },
  db: typeof prisma = prisma,
  store: Pick<McpConnectionStore, "endConnection"> = prismaMcpConnectionStore,
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { role: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // Scoped to the Organization, so a connection of another one is not found.
  const consent = await db.oauthConsent.findFirst({
    where: { id: connectionId, referenceId: organizationId },
    select: { userId: true, clientId: true },
  });

  if (!consent?.userId) {
    throw new NotFoundError("MCP connection not found.");
  }

  const endsAnyone = membership.role === "owner" || membership.role === "admin";
  if (consent.userId !== userId && !endsAnyone) {
    throw new ForbiddenError("Access denied.");
  }

  await store.endConnection({
    userId: consent.userId,
    clientId: consent.clientId,
    organizationId,
  });

  return { id: connectionId };
}
