import { NotFoundError } from "@/server/errors/domain-errors";
import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type GetFeedbackInput = {
  feedbackId: string;
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
  /** Signs each Attachment's read for that many seconds; omitted, unsigned. */
  attachmentUrlExpiresIn?: number;
};

/**
 * One Feedback as the agent surface hands it out, page or Video alike: the
 * listing's item plus `recording`, its form, its steps derived on the first
 * read and cached after, and the transcript of a narrated one. The agent route and the inbox copy share it, so the two
 * documents never disagree.
 */
export async function getFeedback(
  { feedbackId, projectIds, attachmentUrlExpiresIn }: GetFeedbackInput,
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findFirst({
    where: {
      id: feedbackId,
      projectId: { in: projectIds },
    },
    include: feedbackReadInclude,
  });

  if (!feedback) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Feedback not found");
  }

  return toFeedbackRead(
    feedback,
    db,
    isTranscriptionEnabled(),
    attachmentUrlExpiresIn,
  );
}

export type GetFeedbackOutput = Awaited<ReturnType<typeof getFeedback>>;
