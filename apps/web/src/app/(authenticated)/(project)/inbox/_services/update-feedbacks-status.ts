import { prismaStatusConvergence } from "@/app/_domains/integration/_services/_prisma-status-convergence";
import {
  updateStatus,
  type StatusConvergence,
} from "@/app/_domains/integration/_services/update-status";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import type { ActorOf } from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import type { UpdateFeedbacksStatusInput } from "./update-feedbacks-status.schema";

export async function updateFeedbacksStatus(
  {
    projectId,
    feedbackIds,
    status,
    actor,
  }: UpdateFeedbacksStatusInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
  convergence: StatusConvergence = prismaStatusConvergence(db),
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Membership in the Project's Organization needs the loaded Project, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId: actor.userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // Ids outside the Project are skipped, never reported, so the response does
  // not reveal whether an id exists in another Organization.
  const targets = await db.feedback.findMany({
    where: { id: { in: feedbackIds }, projectId },
    select: { id: true },
  });
  const targetIds = targets.map((f) => f.id);

  if (targetIds.length === 0) {
    return { count: 0 };
  }

  // Dashboard bulk edits are always a human in the inbox.
  const updated = await updateStatus(
    { feedbackIds: targetIds, status, actor },
    convergence,
  );

  return { count: updated.length };
}
