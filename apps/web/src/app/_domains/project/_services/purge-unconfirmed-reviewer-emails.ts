import { prisma as defaultPrisma } from "@workspace/db";

import { EMAIL_CONFIRMATION_LIFETIME_MS } from "../_helpers/email-confirmation-link";

type ReviewerClient = {
  reviewer: {
    updateMany: (args: {
      where: {
        pendingEmail: { not: null };
        pendingEmailRequestedAt: { lte: Date };
      };
      data: { pendingEmail: null; pendingEmailRequestedAt: null };
    }) => Promise<{ count: number }>;
  };
};

/**
 * Erases every address awaiting confirmation whose last request is 7 days
 * old, within the hour its link stops working. The Reviewer's confirmed address is
 * never touched: only the awaiting slot is emptied.
 */
export async function purgeUnconfirmedReviewerEmails({
  prisma = defaultPrisma,
  now = () => new Date(),
}: Partial<{ prisma: ReviewerClient; now: () => Date }> = {}) {
  const cutoff = new Date(now().getTime() - EMAIL_CONFIRMATION_LIFETIME_MS);
  const { count } = await prisma.reviewer.updateMany({
    where: {
      pendingEmail: { not: null },
      pendingEmailRequestedAt: { lte: cutoff },
    },
    data: { pendingEmail: null, pendingEmailRequestedAt: null },
  });
  return { erasedAddresses: count };
}
