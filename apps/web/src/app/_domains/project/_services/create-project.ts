import { checkResourceLimit } from "@/server/auth/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { generateApiKey } from "../_helpers/generate-api-key";
import { generatePublicId } from "../_helpers/generate-public-id";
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
  widgetEnabled?: boolean;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
};

/**
 * Creates a Project in the creator's Organization, within its Plan's Projects
 * ceiling, and reads it back. A setting left out takes the database default,
 * the one the dashboard creates with.
 */
export async function createProject(
  {
    name,
    domain,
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
