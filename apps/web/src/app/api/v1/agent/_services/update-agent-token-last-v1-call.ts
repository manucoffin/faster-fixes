import { prisma } from "@workspace/db";

/**
 * Stamps an API token with the moment it was last accepted and, since this is
 * v1, with its last v1 call: the date the dashboard shows so a team can tell
 * which tokens still call the old API. The caller fires it without awaiting:
 * the stamp is usage telemetry, so a failed write must not fail an
 * authenticated request.
 */
export function updateAgentTokenLastV1Call(id: string) {
  const now = new Date();
  return prisma.agentToken.update({
    where: { id },
    data: { lastUsedAt: now, lastV1CallAt: now },
  });
}
