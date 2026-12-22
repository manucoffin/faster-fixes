import { ListedReviewerCreatedViaEnum } from "@/app/_domains/project/_helpers/reviewer-created-via";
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

  // Reviewers of a Video belong to their Video's page, and the import
  // Reviewer is no person: the list holds the people brought to the website.
  const reviewers = await db.reviewer.findMany({
    where: {
      projectId,
      createdVia: { in: ListedReviewerCreatedViaEnum.options },
    },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { feedback: true } } },
  });

  // The link itself is read on demand by an `owner` or `admin` through
  // `getReviewerLink`: the list only says whether it can be rebuilt.
  return reviewers.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    emailsStopped: areReviewerEmailsStopped(r),
    invitedAt: r.invitedAt,
    createdVia: ListedReviewerCreatedViaEnum.parse(r.createdVia),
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
