import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type GetPublishedFeedbackInput = {
  feedbackId: string;
  /** Signed once by the publication, for every Payload version it builds. */
  screenshotUrl: string | null;
};

/**
 * One Feedback as API v2 reads it, for a Webhook event: the same read as
 * `getFeedback`, with the Screenshot link the publication signed and its
 * Attachments unsigned, since a payload is stored and sent again for days.
 * `null` when the Feedback is gone.
 */
export async function getPublishedFeedback(
  { feedbackId, screenshotUrl }: GetPublishedFeedbackInput,
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    include: feedbackReadInclude,
  });
  if (!feedback) return null;

  return toFeedbackRead(feedback, db, isTranscriptionEnabled(), {
    screenshotUrl,
  });
}

export type GetPublishedFeedbackOutput = Awaited<
  ReturnType<typeof getPublishedFeedback>
>;
