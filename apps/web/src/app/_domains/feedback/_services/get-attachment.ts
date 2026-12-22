import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  type AttachmentUploader,
  attachmentReadSelect,
  isUploadedBy,
  toSignedAttachmentRead,
} from "./_attachment-read";

type GetAttachmentInput = {
  attachmentId: string;
  organizationId: string;
  /** The Projects the caller may read: an attached Attachment's whole scope. */
  projectIds: string[];
  /** Whether the caller reads the Feedback and the Comments of those Projects. */
  reads: { feedbacks: boolean; comments: boolean };
  /** The caller as an uploader: the only one who reads an unattached Attachment. */
  uploader: AttachmentUploader;
  /** How long the signed read of its file lasts, in seconds. */
  urlExpiresIn: number;
};

/**
 * One Attachment with a fresh signed read. It has no visibility of its own:
 * one of a Comment is read by whoever reads Comments, one of a Feedback by
 * whoever reads Feedback, within the Projects covered, and an unattached one
 * by its uploader alone. To anyone else it does not exist.
 */
export async function getAttachment(
  {
    attachmentId,
    organizationId,
    projectIds,
    reads,
    uploader,
    urlExpiresIn,
  }: GetAttachmentInput,
  db: typeof prisma = prisma,
) {
  const row = await db.attachment.findFirst({
    where: { id: attachmentId, organizationId },
    select: {
      ...attachmentReadSelect,
      uploaderKind: true,
      uploaderUserId: true,
      uploaderReviewerId: true,
      uploaderTokenId: true,
      feedback: { select: { projectId: true } },
      comment: {
        select: { feedbackId: true, feedback: { select: { projectId: true } } },
      },
    },
  });
  if (!row || !isReadable(row, { projectIds, reads, uploader })) {
    throw new NotFoundError("Attachment not found.");
  }
  return toSignedAttachmentRead(row, urlExpiresIn);
}

function isReadable(
  row: {
    feedback: { projectId: string } | null;
    comment: { feedback: { projectId: string } } | null;
  } & Parameters<typeof isUploadedBy>[0],
  {
    projectIds,
    reads,
    uploader,
  }: Pick<GetAttachmentInput, "projectIds" | "reads" | "uploader">,
) {
  if (row.comment) {
    return (
      reads.comments && projectIds.includes(row.comment.feedback.projectId)
    );
  }
  if (row.feedback) {
    return reads.feedbacks && projectIds.includes(row.feedback.projectId);
  }
  return isUploadedBy(row, uploader);
}
export type GetAttachmentOutput = Awaited<ReturnType<typeof getAttachment>>;
