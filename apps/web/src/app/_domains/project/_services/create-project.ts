import { checkResourceLimit } from "@/server/auth/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { resolveProjectOrigins } from "../_helpers/open-origins";
import { generateApiKey } from "../_helpers/generate-api-key";
import { generatePublicId } from "../_helpers/generate-public-id";
import { enforceOpenOriginsPlan } from "./_open-origins-plan";
import { projectReadSelect, toProjectRead } from "./_project-read";
import {
  FullProjectCoverageRequiredError,
  ProjectsCeilingReachedError,
} from "../_helpers/project-creation-refused-error";

/**
 * Who creates a Project: an `owner` or `admin` in their Organization, or an
 * API token of the Organization, which must cover every Project.
 */
export type ProjectCreator = { organizationId: string } & (
  | { actor: { kind: "user"; userId: string } }
  | {
      actor: { kind: "api"; apiTokenId: string };
      /** `false` when the token is restricted to a chosen list of Projects. */
      coversEveryProject: boolean;
    }
);

type CreateProjectInput = {
  name: string;
  /** Already normalised by the domain schema. */
  domain: string;
  /** As written: normalised and checked here, against `domain`. Empty when absent. */
  extraOrigins?: string[];
  /** As written: normalised and checked here, against the Allowed origins. Empty when absent. */
  openOrigins?: string[];
  widgetEnabled?: boolean;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
};

/**
 * Creates a Project in the creator's Organization, within its Plan's Projects
 * ceiling, and reads it back. A setting left out takes the database default,
 * the one the dashboard creates with. The Extra origins are checked against
 * the domain, and the Open origins against the Allowed origins, by the same
 * function as an update, then held to the Plan's ceiling per Project, and a
 * refusal creates nothing.
 */
export async function createProject(
  {
    name,
    domain,
    extraOrigins = [],
    openOrigins = [],
    widgetEnabled,
    sharedReview,
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
    ...creator
  }: CreateProjectInput & ProjectCreator,
  db: typeof prisma = prisma,
) {
  const { organizationId } = creator;

  if (creator.actor.kind === "user") {
    const membership = await db.member.findFirst({
      where: {
        organizationId,
        userId: creator.actor.userId,
        role: { in: ["owner", "admin"] },
      },
    });

    // The denial needs the loaded membership, so it belongs here rather than
    // at the transport edge.
    if (!membership) {
      throw new ForbiddenError(
        "You do not have permission to create a project.",
      );
    }
  } else if (!("coversEveryProject" in creator && creator.coversEveryProject)) {
    // Refused before the Plan is read: a restricted token learns nothing of it.
    throw new FullProjectCoverageRequiredError();
  }

  const origins = resolveProjectOrigins({ domain, extraOrigins, openOrigins });
  await enforceOpenOriginsPlan(
    db,
    organizationId,
    [],
    origins.openOrigins ?? [],
  );

  const ceiling = await checkResourceLimit(organizationId, "projects", db);
  if (!ceiling.allowed) {
    throw new ProjectsCeilingReachedError(ceiling.denial.metadata);
  }

  // The legacy per-Project key is still required by the row; nobody is shown it.
  const { hash, lastFour } = generateApiKey();

  const project = await db.project.create({
    data: {
      name,
      domain,
      extraOrigins: origins.extraOrigins,
      openOrigins: origins.openOrigins,
      publicId: generatePublicId(),
      apiKeyHash: hash,
      apiKeyLastFour: lastFour,
      organizationId,
      sharedReview,
      notifyReviewerOnReply,
      notifyReviewerOnResolved,
      widgetConfig: { create: { enabled: widgetEnabled } },
    },
    select: projectReadSelect,
  });

  return toProjectRead(project);
}

export type CreateProjectOutput = Awaited<ReturnType<typeof createProject>>;
