import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";

import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type GetFeedbackBatchInput = {
  feedbackIds: string[];
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
  /** Signs each Attachment's read for that many seconds; omitted, unsigned. */
  attachmentUrlExpiresIn?: number;
};

/**
 * Several Feedback by id, each as the single read hands it out, in the order
 * of `feedbackIds`: an import answers with what it just created, in the order
 * it was sent. An id outside `projectIds` is left out.
 */
export async function getFeedbackBatch(
  { feedbackIds, projectIds, attachmentUrlExpiresIn }: GetFeedbackBatchInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.feedback.findMany({
    where: { id: { in: feedbackIds }, projectId: { in: projectIds } },
    include: feedbackReadInclude,
  });

  const position = new Map(feedbackIds.map((id, index) => [id, index]));
  rows.sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));

  const instanceTranscribes = isTranscriptionEnabled();
  return Promise.all(
    rows.map((row) =>
      toFeedbackRead(row, db, instanceTranscribes, { attachmentUrlExpiresIn }),
    ),
  );
}

export type GetFeedbackBatchOutput = Awaited<
  ReturnType<typeof getFeedbackBatch>
>;
