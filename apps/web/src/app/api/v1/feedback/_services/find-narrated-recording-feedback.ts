import { prisma } from "@workspace/db";
import { formatCreatedFeedback } from "../_helpers/format-created-feedback";

type FindNarratedRecordingFeedbackInput = {
  projectId: string;
  /** The identifier the Widget generated when the Recording started. */
  recordingClientId: string;
};

/**
 * The Feedback a narrated Recording upload with this identifier already created
 * in the Project, as its creation answered it, or null. A retry whose first
 * response was lost gets the same Feedback instead of a duplicate.
 */
export async function findNarratedRecordingFeedback({
  projectId,
  recordingClientId,
}: FindNarratedRecordingFeedbackInput) {
  const feedback = await prisma.feedback.findFirst({
    where: { projectId, recordingClientId },
    // Awaiting reply is never selected on a path that serves a Reviewer.
    omit: { awaitingReplySince: true, replyAnsweredAt: true },
    include: { reviewer: { select: { id: true, name: true } } },
  });

  return feedback ? formatCreatedFeedback(feedback) : null;
}

export type FindNarratedRecordingFeedbackOutput = Awaited<
  ReturnType<typeof findNarratedRecordingFeedback>
>;
