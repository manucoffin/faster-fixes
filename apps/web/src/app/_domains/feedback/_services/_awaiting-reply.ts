import type { Prisma } from "@workspace/db/types";

import { toAwaitingReplyEnd } from "../_helpers/awaiting-reply";

// The one writer of Awaiting reply. A Feedback is Awaiting reply when its
// Reviewer posted a Reply after the latest of the team's last Reply, the last
// "No reply needed" and the last change to `resolved` or Archived. Two columns
// hold it: `awaitingReplySince`, the oldest unanswered Reply of the Reviewer,
// and `replyAnsweredAt`, when the team last answered. Each entry point runs
// inside the transaction of the change it follows. The Status choke point
// carries `toAwaitingReplyOnStatusChange` in its own guarded write instead.

type AwaitingReplyDb = Pick<Prisma.TransactionClient, "feedback" | "comment">;

/**
 * A Reply by the Feedback's Reviewer: a Feedback not Awaiting reply becomes
 * so since that Reply; one already Awaiting reply keeps its older start.
 */
export async function startAwaitingReply(
  db: AwaitingReplyDb,
  { feedbackId, replyAt }: { feedbackId: string; replyAt: Date },
) {
  await db.feedback.updateMany({
    where: { id: feedbackId, awaitingReplySince: null },
    data: { awaitingReplySince: replyAt },
  });
}

/** A Reply by the team: the state ends and the conversation is answered now. */
export async function answerAwaitingReply(
  db: AwaitingReplyDb,
  { feedbackId, at }: { feedbackId: string; at: Date },
) {
  await db.feedback.updateMany({
    where: { id: feedbackId },
    data: toAwaitingReplyEnd(at),
  });
}

/**
 * "No reply needed": ends the state of a Feedback Awaiting reply. Returns
 * whether it was, since on any other Feedback it changes nothing.
 */
export async function dismissAwaitingReplyState(
  db: AwaitingReplyDb,
  { feedbackId, at }: { feedbackId: string; at: Date },
) {
  const { count } = await db.feedback.updateMany({
    where: { id: feedbackId, awaitingReplySince: { not: null } },
    data: toAwaitingReplyEnd(at),
  });
  return count > 0;
}

/**
 * A Reply of the Reviewer was deleted: the oldest remaining one written after
 * the conversation was last answered becomes the start, or the state ends.
 * Runs after the deletion, in its transaction.
 */
export async function recheckAwaitingReplyAfterDeletion(
  db: AwaitingReplyDb,
  { feedbackId }: { feedbackId: string },
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { awaitingReplySince: true, replyAnsweredAt: true },
  });
  // An answered Reply removed changes nothing.
  if (!feedback?.awaitingReplySince) return;

  const oldest = await db.comment.findFirst({
    where: {
      feedbackId,
      authorKind: "reviewer",
      ...(feedback.replyAnsweredAt && {
        createdAt: { gt: feedback.replyAnsweredAt },
      }),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { createdAt: true },
  });

  await db.feedback.updateMany({
    where: { id: feedbackId },
    data: { awaitingReplySince: oldest?.createdAt ?? null },
  });
}
