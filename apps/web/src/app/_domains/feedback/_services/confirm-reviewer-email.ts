import {
  fingerprintReviewerEmail,
  getConfirmableEmail,
} from "@/app/_domains/project";
import { prisma } from "@workspace/db";

export type ConfirmReviewerEmailDeps = {
  db?: typeof prisma;
  now?: () => Date;
};

/**
 * A Reviewer confirms, with the secret of their confirmation email, the
 * address awaiting confirmation: it becomes the Reviewer's address, and
 * emails reach it like one a Member typed. Confirming is the Reviewer asking
 * for the emails, so a stop recorded for that address is erased. A dead link
 * confirms nothing and says only that. No Activity entry, no Webhook event,
 * and the Reviewer token, the link generation value and `invitedAt` stay as
 * they were.
 */
export async function confirmReviewerEmail(
  { reviewerId, secret }: { reviewerId: string; secret: string },
  { db = prisma, now = () => new Date() }: ConfirmReviewerEmailDeps = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: {
      id: true,
      pendingEmail: true,
      pendingEmailRequestedAt: true,
      stoppedEmailFingerprints: true,
    },
  });
  if (!reviewer) return { confirmed: false } as const;

  const at = now();
  const email = getConfirmableEmail(secret, reviewer, at);
  if (email === null) return { confirmed: false } as const;

  const fingerprint = fingerprintReviewerEmail(email);
  try {
    // Only while that address still awaits: a Member's edit, a "Cancel" or the
    // erasure since the read above has the last word.
    const { count } = await db.reviewer.updateMany({
      where: { id: reviewerId, pendingEmail: email },
      data: {
        email,
        emailConfirmedAt: at,
        pendingEmail: null,
        pendingEmailRequestedAt: null,
        stoppedEmailFingerprints: reviewer.stoppedEmailFingerprints.filter(
          (stopped) => stopped !== fingerprint,
        ),
      },
    });
    if (count === 0) return { confirmed: false } as const;
  } catch (error) {
    // Another Widget Reviewer of the Project took the address since the
    // request: the link no longer works, and the page reveals nothing more.
    if (isUniqueViolation(error)) return { confirmed: false } as const;
    throw error;
  }

  return { confirmed: true, email } as const;
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
