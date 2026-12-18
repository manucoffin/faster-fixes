import { fingerprintReviewerEmail } from "@/app/_domains/project";
import { prisma } from "@workspace/db";

export type ResumeReviewerEmailsDeps = {
  db?: typeof prisma;
};

/**
 * "Turn emails back on" on the "Replies by email" card: erases the stop
 * recorded for the Reviewer's current address, and that one only. Only the
 * Reviewer does this, never a Member. No Activity entry, no Webhook event.
 */
export async function resumeReviewerEmails(
  { reviewerId }: { reviewerId: string },
  { db = prisma }: ResumeReviewerEmailsDeps = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { email: true, stoppedEmailFingerprints: true },
  });
  if (!reviewer?.email) return;

  const fingerprint = fingerprintReviewerEmail(reviewer.email);
  if (!reviewer.stoppedEmailFingerprints.includes(fingerprint)) return;

  await db.reviewer.update({
    where: { id: reviewerId },
    data: {
      stoppedEmailFingerprints: reviewer.stoppedEmailFingerprints.filter(
        (stopped) => stopped !== fingerprint,
      ),
    },
  });
}
