import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { InboxBadgeCounts } from "../_helpers/inbox-badge";
import type { CountFeedbackToHandleInput } from "./count-feedback-to-handle.schema";

/**
 * What the sidebar badge and the Archive tab need: the Feedback of the Project
 * that are New, those Awaiting reply (Archived included), their overlap, and
 * the Archived ones Awaiting reply.
 */
export async function countFeedbackToHandle(
  { projectId, userId }: CountFeedbackToHandleInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<InboxBadgeCounts & { archivedAwaitingReplyCount: number }> {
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

  const isAwaitingReply = { awaitingReplySince: { not: null } };
  const [
    newCount,
    awaitingReplyCount,
    newAndAwaitingReplyCount,
    archivedAwaitingReplyCount,
  ] = await Promise.all([
    db.feedback.count({ where: { projectId, status: "new" } }),
    db.feedback.count({ where: { projectId, ...isAwaitingReply } }),
    db.feedback.count({
      where: { projectId, status: "new", ...isAwaitingReply },
    }),
    db.feedback.count({
      where: { projectId, status: "archived", ...isAwaitingReply },
    }),
  ]);

  return {
    newCount,
    awaitingReplyCount,
    newAndAwaitingReplyCount,
    archivedAwaitingReplyCount,
  };
}

export type CountFeedbackToHandleOutput = Awaited<
  ReturnType<typeof countFeedbackToHandle>
>;
