import { BadRequestError } from "@/server/errors/domain-errors";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  commentCreatedEvent,
  reviewerNotificationRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";

import { readClientName } from "../_helpers/activity-actor";
import { commentBodyError } from "../_helpers/comment-visibility";
import { assertAttachable, attachAttachments } from "./_attachment-attach";
import { answerAwaitingReply } from "./_awaiting-reply";
import { authorizeFeedbackWrite, type CommentWriter } from "./_comment-writer";
import type { CreateCommentInput } from "./create-comment.schema";

/**
 * Adds a Comment under a Feedback, an Internal note or a Reply, whatever its
 * Status, Archived included, and never changes that Status. A Reply is
 * accepted under an imported Feedback too, though no Reviewer can read it: an
 * import Reviewer is no person. The author is the Member or the API token writing it; the copy
 * of its name keeps the Comment readable once it is gone. A Reply answers the
 * Reviewer and ends Awaiting reply in the same transaction; an Internal note
 * never touches it. A Reply is marked as having a Reviewer notification
 * pending and opens or extends that notification's window, unless `notify`
 * is `false`; whether an email leaves is judged when the window closes.
 * Every Comment, whatever its visibility and `notify`, is announced once
 * stored, which publishes it to Webhook endpoints.
 */
export async function createComment(
  {
    feedbackId,
    body,
    visibility,
    notify = true,
    attachmentIds = [],
    ...writer
  }: CreateCommentInput &
    CommentWriter & {
      /** `false` keeps a Reply silent: no Reviewer notification ever carries it. */
      notify?: boolean;
    },
  db: typeof prisma = prisma,
  requestNotification: (data: {
    reviewerId: string;
    feedbackId: string;
  }) => Promise<unknown> = (data) =>
    inngest.send(buildEvent(reviewerNotificationRequestedEvent, data)),
  announceComment: (data: {
    feedbackId: string;
    commentId: string;
    authorKind: "user" | "api";
  }) => Promise<unknown> = (data) =>
    inngest.send(buildEvent(commentCreatedEvent, data)),
) {
  const bodyError = commentBodyError(body, attachmentIds.length);
  if (bodyError) throw new BadRequestError(bodyError);

  const { name, reviewerId, organizationId } = await authorizeFeedbackWrite(
    db,
    feedbackId,
    writer,
  );
  const { actor } = writer;
  const attaching = { attachmentIds, uploader: actor, organizationId };
  await assertAttachable(db, attaching);
  const isReply = visibility === "reviewer";
  const notifiesReviewer = isReply && notify;

  const created = await db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        feedbackId,
        visibility,
        body,
        authorKind: actor.kind,
        authorUserId: actor.kind === "user" ? actor.userId : null,
        authorTokenId: actor.kind === "api" ? actor.apiTokenId : null,
        authorName: name,
        authorClientName: readClientName(actor),
        notificationPending: notifiesReviewer,
      },
      select: { id: true, createdAt: true },
    });

    await attachAttachments(tx, {
      ...attaching,
      parent: { commentId: comment.id },
    });

    if (isReply) {
      await answerAwaitingReply(tx, { feedbackId, at: comment.createdAt });
    }

    return { id: comment.id };
  });

  // A Comment stays posted when the event is lost: accepted, as for any
  // Webhook event whose internal event is lost.
  await announceComment({
    feedbackId,
    commentId: created.id,
    authorKind: actor.kind,
  }).catch(() => {});

  if (notifiesReviewer) {
    // A Reply stays posted when the event is lost: its mark stays pending and
    // the next window of this Feedback claims it.
    await requestNotification({ reviewerId, feedbackId }).catch(() => {});
  }

  return created;
}
