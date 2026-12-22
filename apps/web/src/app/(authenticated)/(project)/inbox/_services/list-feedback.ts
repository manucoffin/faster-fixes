import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import {
  boardFeedbackSelect,
  toBoardFeedbackItem,
} from "./_board-feedback-projection";
import type { ListFeedbackInput } from "./list-feedback.schema";

/** The Feedback on the board: the Archived ones have their own paged list. */
export async function listFeedback(
  { projectId, userId }: ListFeedbackInput & { userId: string },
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

  const feedback = await db.feedback.findMany({
    where: { projectId, status: { not: "archived" } },
    orderBy: { createdAt: "desc" },
    select: boardFeedbackSelect,
  });

  return feedback.map(toBoardFeedbackItem);
}

export type ListFeedbackOutput = Awaited<ReturnType<typeof listFeedback>>;
