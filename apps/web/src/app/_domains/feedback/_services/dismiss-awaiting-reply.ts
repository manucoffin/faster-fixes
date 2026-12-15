import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import { dismissAwaitingReplyState } from "./_awaiting-reply";
import { authorizeFeedbackWrite, type CommentWriter } from "./_comment-writer";
import type { DismissAwaitingReplyInput } from "./dismiss-awaiting-reply.schema";

/**
 * "No reply needed": ends the Awaiting reply state of a Feedback without a
 * Reply, and records who did it, a Member or an API token, as a
 * `feedback.reply_not_needed` entry in the same transaction. On a Feedback
 * that is not Awaiting reply it succeeds, changes nothing and records nothing.
 * Whoever may answer the conversation may use it.
 */
export async function dismissAwaitingReply(
  { feedbackId, ...writer }: DismissAwaitingReplyInput & CommentWriter,
  db: typeof prisma = prisma,
) {
  const { name } = await authorizeFeedbackWrite(db, feedbackId, writer);
  const entry = toActivityEntryRow(
    "feedback.reply_not_needed",
    {},
    writer.actor,
    name,
  );

  await db.$transaction(async (tx) => {
    const ended = await dismissAwaitingReplyState(tx, {
      feedbackId,
      at: new Date(),
    });
    if (ended) {
      await tx.activityEntry.create({ data: { feedbackId, ...entry } });
    }
  });

  return { id: feedbackId };
}
