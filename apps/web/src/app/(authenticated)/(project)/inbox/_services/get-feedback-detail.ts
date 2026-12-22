import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import {
  inboxFeedbackInclude,
  toInboxFeedbackItem,
} from "./_inbox-feedback-projection";
import type { GetFeedbackDetailInput } from "./get-feedback-detail.schema";

/**
 * One Feedback as the detail Sheet shows it, Archived ones included: a link to
 * a Feedback keeps opening it once it has left the board.
 */
export async function getFeedbackDetail(
  {
    projectId,
    feedbackId,
    userId,
  }: GetFeedbackDetailInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const project = await db.project.findUnique({ where: { id: projectId } });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Membership in the Project's Organization needs the loaded Project, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const feedback = await db.feedback.findFirst({
    where: { id: feedbackId, projectId },
    include: inboxFeedbackInclude,
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  return toInboxFeedbackItem(feedback);
}

export type GetFeedbackDetailOutput = Awaited<
  ReturnType<typeof getFeedbackDetail>
>;
