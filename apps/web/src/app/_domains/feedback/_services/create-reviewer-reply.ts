import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import { buildEvent, commentCreatedEvent } from "@/server/inngest/events";
import { prisma } from "@workspace/db";

import { commentBodyError } from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import { assertAttachable, attachAttachments } from "./_attachment-attach";
import { startAwaitingReply } from "./_awaiting-reply";

/**
 * Adds a Reply written by a Reviewer under a Feedback. A Reviewer's Comment
 * is always a Reply, and only the Feedback's own Reviewer writes as a
 * Reviewer. Whatever the Status, and never changing it. The Reply puts the
 * Feedback in the Awaiting reply state in the same transaction, Archived and
 * `resolved` included. The Reply carries the Attachments the Reviewer
 * uploaded and names by id, and may then have no text. Once stored, the
 * Reply is announced: that publishes it to Webhook endpoints, and opens or
 * extends the window of the email to the Members who follow the Feedback.
 */
export async function createReviewerReply(
  {
    feedbackId,
    body,
    actor,
    attachmentIds = [],
  }: {
    feedbackId: string;
    body: string;
    actor: ActorOf<"reviewer">;
    attachmentIds?: string[];
  },
  db: typeof prisma = prisma,
  announceReply: (data: {
    feedbackId: string;
    commentId: string;
  }) => Promise<unknown> = (data) =>
    inngest.send(
      buildEvent(commentCreatedEvent, { ...data, authorKind: "reviewer" }),
    ),
) {
  const bodyError = commentBodyError(body, attachmentIds.length);
  if (bodyError) throw new BadRequestError(bodyError);

  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      reviewer: { select: { id: true, name: true } },
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  if (feedback.reviewer.id !== actor.reviewerId) {
    throw new ForbiddenError("Only the Reviewer of this Feedback can reply.");
  }

  const attaching = {
    attachmentIds,
    uploader: actor,
    organizationId: feedback.project.organizationId,
  };
  await assertAttachable(db, attaching);

  const created = await db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        feedbackId,
        visibility: "reviewer",
        body,
        authorKind: "reviewer",
        authorReviewerId: actor.reviewerId,
        authorName: feedback.reviewer.name,
      },
      select: { id: true, createdAt: true },
    });

    await attachAttachments(tx, {
      ...attaching,
      parent: { commentId: comment.id },
    });

    await startAwaitingReply(tx, { feedbackId, replyAt: comment.createdAt });

    return { id: comment.id, createdAt: comment.createdAt };
  });

  // A Reply stays posted when the event is lost: the next Reply of the
  // Reviewer opens a window that takes it too. Its Webhook event is lost.
  await announceReply({ feedbackId, commentId: created.id }).catch(() => {});

  return created;
}
