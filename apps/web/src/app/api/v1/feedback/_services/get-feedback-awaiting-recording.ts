import { BadRequestError, ConflictError } from "@/server/errors/domain-errors";
import { getReviewerFeedback } from "./get-reviewer-feedback";

type GetFeedbackAwaitingRecordingInput = {
  feedbackId: string;
  projectId: string;
  reviewerId: string;
  /** The Project's Shared review setting. */
  sharedReview: boolean;
};

/**
 * The page Feedback of a Project that may still take a Recording. Only the
 * Reviewer who created the Feedback may attach one, since the Recording is a
 * copy of their own page session.
 *
 * Read before the request body is touched, so a refused upload is never read.
 */
export async function getFeedbackAwaitingRecording({
  feedbackId,
  projectId,
  reviewerId,
  sharedReview,
}: GetFeedbackAwaitingRecordingInput) {
  const feedback = await getReviewerFeedback({
    feedbackId,
    projectId,
    reviewerId,
    sharedReview,
  });

  // A Recording is fixed at creation: a second upload would orphan the first.
  if (feedback.recordingId) {
    throw new ConflictError("Recording already attached");
  }

  if (feedback.videoId) {
    throw new BadRequestError("Recording is only for a page feedback");
  }

  return feedback;
}

export type GetFeedbackAwaitingRecordingOutput = Awaited<
  ReturnType<typeof getFeedbackAwaitingRecording>
>;
