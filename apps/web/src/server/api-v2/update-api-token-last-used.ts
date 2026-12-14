import { prisma } from "@workspace/db";

/**
 * Stamps an API token with the moment it was last accepted. The caller fires
 * it without awaiting: the stamp is usage telemetry, so a failed write must
 * not fail the request it describes.
 */
export function updateApiTokenLastUsed(id: string) {
  return prisma.agentToken.update({
    where: { id },
    data: { lastUsedAt: new Date() },
  });
}
