import { ConflictError } from "@/server/errors/domain-errors";
import { getReviewerFeedback } from "./get-reviewer-feedback";

type GetFeedbackAwaitingScreenshotInput = {
  feedbackId: string;
  projectId: string;
  reviewerId: string;
  /** The Project's Shared review setting. */
  sharedReview: boolean;
};

/**
 * The Feedback of a Project that may still take a screenshot, read for its own
 * Reviewer only. A Feedback that
 * already carries one is refused rather than overwritten: the stored Asset is
 * referenced by the Feedback alone, so a second upload would orphan it.
 *
 * Read before the request body is touched, so a Feedback that is unknown or
 * already illustrated answers without the upload ever being read.
 */
export async function getFeedbackAwaitingScreenshot({
  feedbackId,
  projectId,
  reviewerId,
  sharedReview,
}: GetFeedbackAwaitingScreenshotInput) {
  const feedback = await getReviewerFeedback({
    feedbackId,
    projectId,
    reviewerId,
    sharedReview,
  });

  if (feedback.screenshotId) {
    // No period: this copy is the published widget API contract.
    throw new ConflictError("Screenshot already attached");
  }

  return feedback;
}

export type GetFeedbackAwaitingScreenshotOutput = Awaited<
  ReturnType<typeof getFeedbackAwaitingScreenshot>
>;
