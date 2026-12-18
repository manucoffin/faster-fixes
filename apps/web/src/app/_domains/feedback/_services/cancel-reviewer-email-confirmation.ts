import { prisma } from "@workspace/db";

export type CancelReviewerEmailConfirmationDeps = {
  db?: typeof prisma;
};

/**
 * "Cancel" on the "Replies by email" card: the address awaiting confirmation
 * goes, and with it every link sent to it. The Reviewer's address and its
 * confirmed time stay as they were. No Activity entry, no Webhook event.
 */
export async function cancelReviewerEmailConfirmation(
  { reviewerId }: { reviewerId: string },
  { db = prisma }: CancelReviewerEmailConfirmationDeps = {},
) {
  await db.reviewer.updateMany({
    where: { id: reviewerId },
    data: { pendingEmail: null, pendingEmailRequestedAt: null },
  });
}
