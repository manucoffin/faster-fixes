import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

type GetReviewerFeedbackInput = {
  feedbackId: string;
  projectId: string;
  /** The Reviewer of the token, who must be the Feedback's own Reviewer. */
  reviewerId: string;
};

/**
 * One Feedback of a Project, read before the widget edits, deletes or attaches
 * to it. Only the Feedback's own Reviewer may act on it, whatever its Status:
 * another active Reviewer of the Project is refused.
 */
export async function getReviewerFeedback({
  feedbackId,
  projectId,
  reviewerId,
}: GetReviewerFeedbackInput) {
  const feedback = await prisma.feedback.findFirst({
    where: { id: feedbackId, projectId },
  });

  if (!feedback) {
    // No period: this copy is the published widget API contract.
    throw new NotFoundError("Feedback not found");
  }

  if (feedback.reviewerId !== reviewerId) {
    throw new ForbiddenError("Feedback belongs to another reviewer");
  }

  return feedback;
}

export type GetReviewerFeedbackOutput = Awaited<
  ReturnType<typeof getReviewerFeedback>
>;
