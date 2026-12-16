import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { getAgentTokenCoverage } from "../_helpers/get-agent-token-coverage";
import { getAgentTokenState } from "@/app/_domains/organization/_helpers/get-agent-token-state";
import { isStillCallingApiV1 } from "@/app/_domains/organization/_helpers/is-still-calling-api-v1";
import type { ListAgentTokensInput } from "./list-agent-tokens.schema";

export async function listAgentTokens(
  { organizationId, userId }: ListAgentTokensInput & { userId: string },
  db: typeof prisma = prisma,
  now: Date = new Date(),
) {
  // The denial needs the loaded membership, so it belongs here rather than at
  // the transport edge. Any member may read the tokens; only owners and admins
  // may write them.
  const membership = await db.member.findFirst({
    where: {
      organizationId,
      userId,
    },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const tokens = await db.agentToken.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      tokenLastFour: true,
      scopes: true,
      isActive: true,
      lastUsedAt: true,
      lastV1CallAt: true,
      expiresAt: true,
      createdAt: true,
      revokedAt: true,
      createdBy: { select: { user: { select: { name: true } } } },
      coversAllProjects: true,
      projects: {
        select: { project: { select: { id: true, name: true } } },
        orderBy: { project: { name: "asc" } },
      },
    },
  });

  return tokens.map(
    ({ createdBy, isActive, coversAllProjects, projects, ...token }) => ({
      ...token,
      coverage: getAgentTokenCoverage({
        coversAllProjects,
        projects: projects.map(({ project }) => project),
      }),
      // Null for a token issued before the creator was recorded, and once the
      // creator has left the Organization.
      creatorName: createdBy?.user.name ?? null,
      state: getAgentTokenState({ ...token, isActive }, now),
      // The page marks it only once the end of v1 is dated.
      stillCallsV1: isStillCallingApiV1({ ...token, isActive }, now),
    }),
  );
}

export type ListAgentTokensOutput = Awaited<ReturnType<typeof listAgentTokens>>;
