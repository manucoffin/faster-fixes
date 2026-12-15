import type { ActorOf, FeedbackStatus } from "@/app/_domains/feedback";
import { prismaStatusConvergence } from "./_prisma-status-convergence";
import { updateStatus, type StatusConvergence } from "./update-status";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

type UpdateFeedbackStatusAsAgentInput = {
  feedbackId: string;
  status: FeedbackStatus;
  /** The Projects the API token's coverage reaches: the write's whole scope. */
  coveredProjects: Array<{ id: string }>;
  /** The calling API token. */
  actor: ActorOf<"api">;
  /** `false` announces no resolution to the Reviewer. */
  notify?: boolean;
};

/**
 * Sets a Feedback's Status on behalf of an API token, for v1 and v2. The
 * dashboard has its own `updateFeedbackStatus`: that one authorizes on
 * Membership of the Feedback's Organization and records a `user` Actor, this
 * one on the token's Project coverage and records an `api` Actor.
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
    select: { id: true, status: true },
  });

  if (!feedback) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Feedback not found");
  }

  const previousStatus = feedback.status;

  // An `api` Actor writes and converges the Trackers only on a real change:
  // an agent looping over a queue re-sets the Status it already read (ADR-0007).
  await updateStatus(
    { feedbackIds: [feedback.id], status, actor, notify },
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
