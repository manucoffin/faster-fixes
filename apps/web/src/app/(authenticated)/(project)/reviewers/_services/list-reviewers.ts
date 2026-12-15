import { buildReviewerLink } from "@/app/_domains/project/_helpers/reviewer-link";
import { areReviewerEmailsStopped } from "@/app/_domains/project/_helpers/stop-link";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { ListReviewersInput } from "./list-reviewers.schema";

export async function listReviewers(
  { projectId, userId }: ListReviewersInput & { userId: string },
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

  // Reviewers that came through a Share link belong to their Video, not here.
  const reviewers = await db.reviewer.findMany({
    where: { projectId, videoId: null },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { feedback: true } },
      // One imported Feedback marks the import Reviewer, which holds no address.
      feedback: { where: { origin: "import" }, select: { id: true }, take: 1 },
    },
  });

  // The link itself is read on demand by an `owner` or `admin` through
  // `getReviewerLink`: the list only says whether it can be rebuilt.
  return reviewers.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    emailsStopped: areReviewerEmailsStopped(r),
    invitedAt: r.invitedAt,
    canHoldEmail: r.feedback.length === 0,
    hasLink:
      buildReviewerLink({
        domain: project.domain,
        tokenEncrypted: r.tokenEncrypted,
      }) !== null,
    isActive: r.isActive,
    createdAt: r.createdAt,
    feedbackCount: r._count.feedback,
  }));
}

export type ListReviewersOutput = Awaited<ReturnType<typeof listReviewers>>;
