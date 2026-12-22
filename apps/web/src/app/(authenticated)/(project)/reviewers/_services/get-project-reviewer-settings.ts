import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import type { GetProjectReviewerSettingsInput } from "./get-project-reviewer-settings.schema";

/**
 * What a Project does for its Reviewers, read by any Member, with whether the
 * caller may change it: an `owner` or `admin` only.
 */
export async function getProjectReviewerSettings(
  { projectId, userId }: GetProjectReviewerSettingsInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      organizationId: true,
      sharedReview: true,
      openOrigins: true,
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: true,
    },
  });
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId },
    select: { role: true },
  });
  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  return {
    sharedReview: project.sharedReview,
    // Any listed entry, even one that opens nothing today: it may open later.
    hasOpenOrigins: project.openOrigins.length > 0,
    notifyReviewerOnReply: project.notifyReviewerOnReply,
    notifyReviewerOnResolved: project.notifyReviewerOnResolved,
    canUpdate: membership.role === "owner" || membership.role === "admin",
  };
}

export type GetProjectReviewerSettingsOutput = Awaited<
  ReturnType<typeof getProjectReviewerSettings>
>;
