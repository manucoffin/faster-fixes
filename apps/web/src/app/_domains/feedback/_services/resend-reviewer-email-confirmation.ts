import { NotFoundError } from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  reviewerEmailConfirmationRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";

export type ResendReviewerEmailConfirmationDeps = {
  db?: typeof prisma;
  now?: () => Date;
  sendEvent?: (data: {
    reviewerId: string;
    feedbackId: string | null;
  }) => Promise<unknown>;
};

/**
 * "Send again" on the "Replies by email" card: the address already awaiting
 * confirmation gets its email again, and its 7 days start over. The secret
 * depends on the address only, so the links of the earlier emails keep
 * working. With nothing awaiting any more, nothing is sent. No Activity entry,
 * no Webhook event.
 */
export async function resendReviewerEmailConfirmation(
  { reviewerId, feedbackId }: { reviewerId: string; feedbackId: string | null },
  {
    db = prisma,
    now = () => new Date(),
    sendEvent = (data) =>
      inngest.send(buildEvent(reviewerEmailConfirmationRequestedEvent, data)),
  }: ResendReviewerEmailConfirmationDeps = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { pendingEmail: true },
  });
  if (!reviewer) throw new NotFoundError("Reviewer not found.");
  if (reviewer.pendingEmail === null) return { requested: false } as const;

  await db.reviewer.update({
    where: { id: reviewerId },
    data: { pendingEmailRequestedAt: now() },
  });
  await sendEvent({ reviewerId, feedbackId });

  return { requested: true } as const;
}
