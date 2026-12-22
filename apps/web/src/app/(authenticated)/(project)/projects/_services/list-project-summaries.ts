import type { FeedbackStatus } from "@/app/_domains/feedback";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { ListProjectSummariesInput } from "./list-project-summaries.schema";

/**
 * The Organization's Projects as the Projects page shows them, most recent
 * activity first. Archived Feedback counts only when it is Awaiting reply, as
 * in the sidebar badge.
 */
export async function listProjectSummaries(
  { organizationId, userId }: ListProjectSummariesInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("You do not have access to this organization.");
  }

  const projects = await db.project.findMany({
    where: { organizationId },
    select: { id: true, name: true, domain: true, createdAt: true },
  });

  const statusGroups = await db.feedback.groupBy({
    by: ["projectId", "status"],
    where: { projectId: { in: projects.map(({ id }) => id) } },
    // Counting a nullable column counts its non-null values only.
    _count: { _all: true, awaitingReplySince: true },
    _max: { createdAt: true },
  });

  return projects
    .map(({ createdAt, ...project }) => {
      const groups = statusGroups.filter(
        ({ projectId }) => projectId === project.id,
      );
      const countOf = (status: FeedbackStatus) =>
        groups.find((group) => group.status === status)?._count._all ?? 0;

      const lastFeedbackAt = groups.reduce<Date | null>(
        (latest, { _max }) =>
          _max.createdAt && (!latest || _max.createdAt > latest)
            ? _max.createdAt
            : latest,
        null,
      );

      return {
        lastActivityAt: lastFeedbackAt ?? createdAt,
        summary: {
          ...project,
          newCount: countOf("new"),
          inProgressCount: countOf("in_progress"),
          resolvedCount: countOf("resolved"),
          awaitingReplyCount: groups.reduce(
            (total, { _count }) => total + _count.awaitingReplySince,
            0,
          ),
          lastFeedbackAt,
        },
      };
    })
    .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime())
    .map(({ summary }) => summary);
}

export type ListProjectSummariesOutput = Awaited<
  ReturnType<typeof listProjectSummaries>
>;
