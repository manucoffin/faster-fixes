import { getConfirmableEmail } from "@/app/_domains/project";
import { prisma } from "@workspace/db";

/**
 * What a page opened from a confirmation email shows: the address the secret
 * would confirm, or null when the link no longer works. Opening the link
 * confirms nothing, so a mail scanner following it changes nothing.
 */
export async function findReviewerEmailConfirmation(
  { reviewerId, secret }: { reviewerId: string; secret: string },
  {
    db = prisma,
    now = () => new Date(),
  }: { db?: typeof prisma; now?: () => Date } = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { id: true, pendingEmail: true, pendingEmailRequestedAt: true },
  });
  if (!reviewer) return null;

  const email = getConfirmableEmail(secret, reviewer, now());
  return email === null ? null : { email };
}

export type FindReviewerEmailConfirmationOutput = Awaited<
  ReturnType<typeof findReviewerEmailConfirmation>
>;
