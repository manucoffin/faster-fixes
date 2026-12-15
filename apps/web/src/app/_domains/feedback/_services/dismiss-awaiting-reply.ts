import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import type { ActorOf } from "../_types/actor";
import { dismissAwaitingReplyState } from "./_awaiting-reply";
import type { DismissAwaitingReplyInput } from "./dismiss-awaiting-reply.schema";

/**
 * "No reply needed": ends the Awaiting reply state of a Feedback without a
 * Reply, and records who did it as a `feedback.reply_not_needed` entry in the
 * same transaction. On a Feedback that is not Awaiting reply it succeeds,
 * changes nothing and records nothing.
 */
export async function dismissAwaitingReply(
  { feedbackId, actor }: DismissAwaitingReplyInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { project: { select: { organizationId: true } } },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: {
      organizationId: feedback.project.organizationId,
      userId: actor.userId,
    },
    select: { user: { select: { name: true, email: true } } },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const entry = toActivityEntryRow(
    "feedback.reply_not_needed",
    {},
    actor,
    membership.user.name || membership.user.email,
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
