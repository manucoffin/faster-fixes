import { createHash, timingSafeEqual } from "node:crypto";

import { prisma } from "@workspace/db";

import { resolveApiTokenCoverage } from "./resolve-api-token-coverage";

/**
 * The API token an `Authorization: Bearer` header carries, shared by v1 and
 * v2, `null` when the header is absent, malformed, unknown, revoked or
 * expired. The token is looked up by its hash whatever its prefix, so
 * `ff_agent_` and `ff_api_` tokens both authenticate.
 *
 * The Project coverage is resolved here, once per request, into `projects`:
 * the Projects the token reaches, which every service filters by.
 */
export async function findApiToken(
  authorization: string | null | undefined,
  now: Date = new Date(),
) {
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
      expiresAt: true,
      coversAllProjects: true,
      projects: { select: { projectId: true } },
      organization: {
        select: { projects: { select: { id: true, publicId: true } } },
      },
    },
  });
  if (!apiToken) return null;

  // Defense in depth: the lookup already matched on the hash.
  const stored = Buffer.from(apiToken.tokenHash, "hex");
  const computed = Buffer.from(computedHash, "hex");
  if (stored.length !== computed.length || !timingSafeEqual(stored, computed)) {
    return null;
  }

  // An expired token is refused like a revoked one.
  if (apiToken.expiresAt && apiToken.expiresAt <= now) return null;

  const chosenProjectIds = apiToken.projects.map(({ projectId }) => projectId);

  return {
    id: apiToken.id,
    name: apiToken.name,
    scopes: apiToken.scopes,
    organizationId: apiToken.organizationId,
    createdAt: apiToken.createdAt,
    expiresAt: apiToken.expiresAt,
    /** The chosen list as stored, `null` when the token covers every Project. */
    coveredProjectIds: apiToken.coversAllProjects ? null : chosenProjectIds,
    projects: resolveApiTokenCoverage({
      coversAllProjects: apiToken.coversAllProjects,
      chosenProjectIds,
      organizationProjects: apiToken.organization.projects,
    }),
  };
}

export type FindApiTokenOutput = Awaited<ReturnType<typeof findApiToken>>;

/** The same token, narrowed to the authenticated case. */
export type AuthenticatedApiToken = NonNullable<FindApiTokenOutput>;
