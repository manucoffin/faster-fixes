import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import type { UpdateProjectReviewerSettingsInput } from "./update-project-reviewer-settings.schema";

/**
 * Changes what a Project does for its Reviewers, for an `owner` or `admin`.
 * A setting left out stays as it is. A notification switch applies to every
 * window that closes from now on; Shared review is a read rule of the Widget,
 * applied to the next request. Neither sends an email or publishes a Webhook
 * event.
 */
export async function updateProjectReviewerSettings(
  {
    projectId,
    sharedReview,
    notifyReviewerOnReply,
    notifyReviewerOnResolved,
    userId,
  }: UpdateProjectReviewerSettingsInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });
  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  const membership = await db.member.findFirst({
    where: {
      organizationId: project.organizationId,
      userId,
      role: { in: ["owner", "admin"] },
    },
    select: { id: true },
  });
  if (!membership) {
    throw new ForbiddenError(
      "Only owners and admins can change the Reviewer settings.",
    );
  }

  const updated = await db.project.update({
    where: { id: projectId },
    data: { sharedReview, notifyReviewerOnReply, notifyReviewerOnResolved },
    select: {
      sharedReview: true,
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: true,
    },
  });

  return updated;
}
