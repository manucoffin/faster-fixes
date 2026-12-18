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
    await db.reviewer.update({
      where: { id: reviewerId },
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
