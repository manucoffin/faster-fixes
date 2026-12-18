import { NotFoundError } from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  reviewerEmailConfirmationRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";

import type { RequestReviewerEmailConfirmationInput } from "./request-reviewer-email-confirmation.schema";

export type RequestReviewerEmailConfirmationDeps = {
  db?: typeof prisma;
  now?: () => Date;
  sendEvent?: (data: {
    reviewerId: string;
    feedbackId: string | null;
  }) => Promise<unknown>;
};

/**
 * A Reviewer asks, from the Feedback page or the Share link page, to be emailed at an address. The
 * address goes to the slot awaiting confirmation, never to the Reviewer's
 * address, and a background function emails it its confirmation link. The
 * address the Reviewer already holds changes nothing. No Activity entry, no
 * Webhook event, and the Reviewer token, the link generation value and
 * `invitedAt` stay as they were.
 */
export async function requestReviewerEmailConfirmation(
  {
    reviewerId,
    feedbackId,
    email,
  }: RequestReviewerEmailConfirmationInput & {
    reviewerId: string;
    /** The Feedback page it was asked from; null on the Share link page. */
    feedbackId: string | null;
  },
  {
    db = prisma,
    now = () => new Date(),
    sendEvent = (data) =>
      inngest.send(buildEvent(reviewerEmailConfirmationRequestedEvent, data)),
  }: RequestReviewerEmailConfirmationDeps = {},
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { email: true },
  });
  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  if (reviewer.email === email) return { requested: false } as const;

  await db.reviewer.update({
    where: { id: reviewerId },
    data: { pendingEmail: email, pendingEmailRequestedAt: now() },
  });
  await sendEvent({ reviewerId, feedbackId });

  return { requested: true } as const;
}
