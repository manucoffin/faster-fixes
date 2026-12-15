import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

type GetReviewerFeedbackInput = {
  feedbackId: string;
  projectId: string;
  /** The Reviewer of the token, who must be the Feedback's own Reviewer. */
  reviewerId: string;
  /** The Project's Shared review setting. */
  sharedReview: boolean;
};

/**
 * One Feedback of a Project, read before the widget edits, deletes or attaches
 * to it. Only the Feedback's own Reviewer may act on it, whatever its Status.
 * With Shared review on, another active Reviewer of the Project is refused;
 * with it off, they are told the Feedback does not exist, exactly as for an
 * unknown id, and so is everyone about an imported Feedback.
 */
export async function getReviewerFeedback({
  feedbackId,
  projectId,
  reviewerId,
  sharedReview,
}: GetReviewerFeedbackInput) {
  const feedback = await prisma.feedback.findFirst({
    where: { id: feedbackId, projectId },
  });

  // No period: this copy is the published widget API contract.
  const notFound = new NotFoundError("Feedback not found");

  if (!feedback) {
    throw notFound;
  }

  if (!sharedReview && !isVisibleToReviewerAlone(feedback, reviewerId)) {
    throw notFound;
  }

  if (feedback.reviewerId !== reviewerId) {
    throw new ForbiddenError("Feedback belongs to another reviewer");
  }

  return feedback;
}

// An import may attribute its Feedback to a Widget Reviewer of the same name,
// so the origin is checked as well as the Reviewer.
function isVisibleToReviewerAlone(
  feedback: { reviewerId: string; origin: string },
  reviewerId: string,
) {
  return feedback.reviewerId === reviewerId && feedback.origin !== "import";
}

export type GetReviewerFeedbackOutput = Awaited<
  ReturnType<typeof getReviewerFeedback>
>;
