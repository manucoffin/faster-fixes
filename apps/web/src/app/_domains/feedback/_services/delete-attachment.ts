import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import type { ActorOf } from "../_types/actor";
import { toActivityEntryRow } from "../_helpers/activity-actor";
import { CommentWouldBeEmptyError } from "../_helpers/attachment-refusal";
import {
  canDeleteComment,
  canRemoveFeedbackAttachment,
} from "../_helpers/comment-permissions";
import { freeAttachmentFiles } from "@/server/storage/attachment-files";
import { isUploadedBy } from "./_attachment-read";
import { readMembership, readTokenName } from "./_comment-writer";

/** Who asks to remove an Attachment, with the reach of their kind. */
type AttachmentRemover =
  | {
      organizationId: string;
      actor: ActorOf<"api">;
      /** The Projects the token covers: outside them an Attachment is missing. */
      projectIds: string[];
      /** Whether the token writes the Feedback and the Comments of those Projects. */
      writes: { feedbacks: boolean; comments: boolean };
    }
  | { actor: ActorOf<"user"> };

type DeleteAttachmentInput = { attachmentId: string } & AttachmentRemover;

const removableAttachmentSelect = {
  id: true,
  organizationId: true,
  assetId: true,
  filename: true,
  feedbackId: true,
  commentId: true,
  uploaderKind: true,
  uploaderUserId: true,
  uploaderReviewerId: true,
  uploaderTokenId: true,
  feedback: { select: { projectId: true } },
  comment: {
    select: {
      feedbackId: true,
      body: true,
      authorKind: true,
      authorUserId: true,
      authorTokenId: true,
      feedback: { select: { projectId: true } },
    },
  },
} as const;

/**
 * Removes one Attachment for good and frees its file, for whoever may delete
 * its parent. One of a Comment: through a token, whoever writes Comments; in
 * the dashboard, the Comment's author, an `owner` or an `admin`. One of a
 * Feedback: through a token, whoever writes Feedback; in the dashboard, an
 * `owner` or an `admin`. A token reaches only the Projects it covers, and an
 * unattached Attachment is removed by its uploader alone; to anyone else out
 * of reach it does not exist. The last Attachment of a Comment with no body
 * stays: the Comment is deleted instead. Removing an attached one writes a
 * `feedback.attachment_removed` entry in the same transaction.
 */
export async function deleteAttachment(
  { attachmentId, ...remover }: DeleteAttachmentInput,
  db: typeof prisma = prisma,
) {
  const row = await db.attachment.findFirst({
    where: {
      id: attachmentId,
      ...("organizationId" in remover
        ? { organizationId: remover.organizationId }
        : {}),
    },
    select: removableAttachmentSelect,
  });
  if (!row) throw new NotFoundError("Attachment not found.");

  const actorName =
    "projectIds" in remover
      ? await authorizeTokenRemoval(db, row, remover)
      : await authorizeMemberRemoval(db, row, remover.actor);

  const parentFeedbackId = row.feedbackId ?? row.comment?.feedbackId ?? null;
  const entry =
    parentFeedbackId === null
      ? null
      : toActivityEntryRow(
          "feedback.attachment_removed",
          {
            filename: row.filename,
            parent: row.comment ? "comment" : "feedback",
          },
          remover.actor,
          actorName,
        );

  await db.$transaction(async (tx) => {
    if (row.comment && row.commentId && row.comment.body.trim() === "") {
      const left = await tx.attachment.count({
        where: { commentId: row.commentId },
      });
      if (left <= 1) throw new CommentWouldBeEmptyError();
    }

    // Guarded by the parent read: one attached since the read is not removed
    // as an unattached one.
    const { count } = await tx.attachment.deleteMany({
      where: {
        id: row.id,
        feedbackId: row.feedbackId,
        commentId: row.commentId,
      },
    });
    if (count === 0) throw new NotFoundError("Attachment not found.");

    if (entry && parentFeedbackId) {
      await tx.activityEntry.create({
        data: { feedbackId: parentFeedbackId, ...entry },
      });
    }
  });

  await freeAttachmentFiles([row], db);
}

type RemovableAttachment = Prisma.AttachmentGetPayload<{
  select: typeof removableAttachmentSelect;
}>;

type TokenRemover = Extract<AttachmentRemover, { projectIds: string[] }>;

/** A token's reach: its scopes, within its coverage. Returns its name. */
async function authorizeTokenRemoval(
  db: typeof prisma,
  row: RemovableAttachment,
  token: TokenRemover,
) {
  if (!isRemovableByToken(row, token)) {
    throw new NotFoundError("Attachment not found.");
  }
  return readTokenName(db, token.actor.apiTokenId);
}

function isRemovableByToken(
  row: RemovableAttachment,
  { actor, projectIds, writes }: TokenRemover,
) {
  if (row.comment) {
    return (
      writes.comments && projectIds.includes(row.comment.feedback.projectId)
    );
  }
  if (row.feedback) {
    return writes.feedbacks && projectIds.includes(row.feedback.projectId);
  }
  return isUploadedBy(row, actor);
}

/**
 * A Member's reach: the Organization's Attachments are theirs to read, so a
 * Role that may not remove one is refused rather than told it is missing.
 * Returns the Member's name.
 */
async function authorizeMemberRemoval(
  db: typeof prisma,
  row: RemovableAttachment,
  actor: ActorOf<"user">,
) {
  const isAttached = row.comment !== null || row.feedback !== null;
  if (!isAttached && !isUploadedBy(row, actor)) {
    throw new NotFoundError("Attachment not found.");
  }
  const membership = await readMembership(db, row.organizationId, actor.userId);
  if (row.comment && !canDeleteComment(row.comment, { actor, ...membership })) {
    throw new ForbiddenError(
      "Only the author, an owner or an admin can remove this file.",
    );
  }
  if (row.feedback && !canRemoveFeedbackAttachment(membership.role)) {
    throw new ForbiddenError("Only an owner or an admin can remove this file.");
  }
  return membership.name;
}
