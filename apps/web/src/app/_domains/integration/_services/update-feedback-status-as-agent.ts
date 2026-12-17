import type { ActorOf, FeedbackStatus } from "@/app/_domains/feedback";
import { prismaStatusConvergence } from "./_prisma-status-convergence";
import { updateStatus, type StatusConvergence } from "./update-status";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

type UpdateFeedbackStatusAsAgentInput = {
  feedbackId: string;
  status: FeedbackStatus;
  /** The Projects the caller reaches: the write's whole scope. */
  coveredProjects: Array<{ id: string }>;
  /** The calling API token, or the Member of an MCP connection. */
  actor: ActorOf<"api" | "user">;
  /** `false` announces no resolution to the Reviewer. */
  notify?: boolean;
};

/**
 * Sets a Feedback's Status through the API, for v1, v2 and MCP: on behalf of
 * an API token, or of a Member through an MCP connection, who must still be
 * a Member of the Feedback's Organization. Either way it authorizes on the
 * Projects the caller reaches, and re-setting the Status a Feedback already
 * has writes nothing (ADR-0007). The dashboard has its own
 * `updateFeedbackStatus`, where a re-set still converges the Trackers.
 */
export async function updateFeedbackStatusAsAgent(
  {
    feedbackId,
    status,
    coveredProjects,
    actor,
    notify,
  }: UpdateFeedbackStatusAsAgentInput,
  db: typeof prisma = prisma,
  convergence: StatusConvergence = prismaStatusConvergence(db),
) {
  const feedback = await db.feedback.findFirst({
    where: {
      id: feedbackId,
      projectId: { in: coveredProjects.map((p) => p.id) },
    },
    select: {
      id: true,
      status: true,
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Feedback not found");
  }

  if (actor.kind === "user") {
    const membership = await db.member.findFirst({
      where: {
        organizationId: feedback.project.organizationId,
        userId: actor.userId,
      },
      select: { id: true },
    });
    if (!membership) throw new ForbiddenError("Access denied.");
  }

  const previousStatus = feedback.status;

  // Only a real change is written and converged: an agent looping over a
  // queue re-sets the Status it already read (ADR-0007).
  await updateStatus(
    { feedbackIds: [feedback.id], status, actor, notify, throughApi: true },
    convergence,
  );

  const updated = await db.feedback.findUniqueOrThrow({
    where: { id: feedback.id },
    select: { id: true, status: true, updatedAt: true },
  });

  // `previousStatus` travels back so the boundary can name the transition in
  // its access log without reading the row a second time.
  return {
    id: updated.id,
    status: updated.status,
    updatedAt: updated.updatedAt,
    previousStatus,
  };
}

export type UpdateFeedbackStatusAsAgentOutput = Awaited<
  ReturnType<typeof updateFeedbackStatusAsAgent>
>;
