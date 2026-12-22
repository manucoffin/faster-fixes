import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { UpdateAgentTokenInput } from "./update-agent-token.schema";

export async function updateAgentToken(
  {
    organizationId,
    tokenId,
    name,
    userId,
  }: UpdateAgentTokenInput & { userId: string },
  db: typeof prisma = prisma,
) {
  // Both branches need loaded rows (the caller's membership, then the token
  // scoped to the Organization), so they belong here.
  const membership = await db.member.findFirst({
    where: {
      organizationId,
      userId,
      role: { in: ["owner", "admin"] },
    },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const token = await db.agentToken.findFirst({
    where: { id: tokenId, organizationId },
  });

  if (!token) {
    throw new NotFoundError("API key not found.");
  }

  await db.agentToken.update({
    where: { id: tokenId },
    data: { name },
  });

  return { id: tokenId };
}
