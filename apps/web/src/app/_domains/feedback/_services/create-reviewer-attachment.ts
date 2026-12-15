import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  attachmentFileErrors,
  toAttachmentFileSentence,
} from "../_helpers/attachment-types";
import { createAttachment } from "./create-attachment";
import type { CreateReviewerAttachmentInput } from "./create-reviewer-attachment.schema";

/**
 * A full Attachment storage, refused to a Reviewer. Still a `ForbiddenError`;
 * told apart from the refusal of another Reviewer's Feedback only where a
 * page answers with its own codes.
 */
export class ReviewerAttachmentStorageFullError extends ForbiddenError {}

/**
 * Reserves an Attachment a Reviewer is about to add to a Reply under their
 * own Feedback, uploaded by that Reviewer, and returns the URL that takes the
 * file. Only the Feedback's own Reviewer uploads there, as only they reply.
 * A full Attachment storage is refused with a sentence naming neither the
 * Plan nor the Organization: the Reviewer is not told about its billing.
 */
export async function createReviewerAttachment(
  {
    feedbackId,
    reviewerId,
    filename,
    contentType,
    size,
  }: CreateReviewerAttachmentInput & {
    feedbackId: string;
    reviewerId: string;
  },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { reviewerId: true, project: { select: { organizationId: true } } },
  });
  if (!feedback) throw new NotFoundError("Feedback not found.");
  if (feedback.reviewerId !== reviewerId) {
    throw new ForbiddenError(
      "Only the Reviewer of this Feedback can add files.",
    );
  }

  const [error] = attachmentFileErrors({ filename, contentType, size });
  if (error) throw new BadRequestError(toAttachmentFileSentence(error));

  const result = await createAttachment(
    {
      organizationId: feedback.project.organizationId,
      filename,
      contentType,
      size,
      uploader: { kind: "reviewer", reviewerId },
    },
    db,
  );
  if (result.storageFull) {
    throw new ReviewerAttachmentStorageFullError(
      `${filename} could not be added.`,
    );
  }
  return { attachmentId: result.attachment.id, uploadUrl: result.uploadUrl };
}
