import { prisma } from "@workspace/db";

export type RemoveReviewerEmailDeps = {
  db?: typeof prisma;
};

/**
 * "Stop emails" and "Remove address" on the "Replies by email" card: the
 * Reviewer's address, its confirmed time and any address awaiting
 * confirmation go at once. The stopped fingerprints stay, so an address that
 * used the Stop link and is set again by a Member is still stopped. No
 * Activity entry, no Webhook event.
 */
export async function removeReviewerEmail(
  { reviewerId }: { reviewerId: string },
  { db = prisma }: RemoveReviewerEmailDeps = {},
) {
  await db.reviewer.updateMany({
    where: { id: reviewerId },
    data: {
      email: null,
      emailConfirmedAt: null,
      pendingEmail: null,
      pendingEmailRequestedAt: null,
    },
  });
}
