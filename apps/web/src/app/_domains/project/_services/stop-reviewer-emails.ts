import { prisma } from "@workspace/db";

import {
  fingerprintReviewerEmail,
  isStopLinkSecretValid,
} from "../_helpers/stop-link";

/**
 * Stops the emails to the Reviewer a Stop link names, by recording the
 * fingerprint of their current address. A dead link, a deleted Reviewer and
 * a Reviewer with no address change nothing, and the caller never learns
 * which: the answer is the same neutral confirmation.
 */
export async function stopReviewerEmails(
  { reviewerId, secret }: { reviewerId: string; secret: string },
  db: typeof prisma = prisma,
) {
  if (!isStopLinkSecretValid(reviewerId, secret)) return;

  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { email: true, stoppedEmailFingerprints: true },
  });
  if (!reviewer?.email) return;

  const fingerprint = fingerprintReviewerEmail(reviewer.email);
  if (reviewer.stoppedEmailFingerprints.includes(fingerprint)) return;

  await db.reviewer.update({
    where: { id: reviewerId },
    data: { stoppedEmailFingerprints: { push: fingerprint } },
  });
}
