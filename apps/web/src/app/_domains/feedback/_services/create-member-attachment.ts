import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  type AttachmentFileError,
  attachmentFileErrors,
} from "../_helpers/attachment-types";
import { authorizeFeedbackWrite } from "./_comment-writer";
import { createAttachment } from "./create-attachment";
import type { CreateMemberAttachmentInput } from "./create-member-attachment.schema";

const ATTACHMENT_STORAGE_FULL_SENTENCE =
  "Your Organization has used all of its Attachment storage. Remove Attachments or change Plan to add more.";

// The inbox words a refusal for a Member, not for an API caller.
function toMemberSentence(error: AttachmentFileError) {
  if (
    error.code === "unsupported_type" ||
    error.code === "extension_mismatch"
  ) {
    return "This file type is not supported.";
  }
  if (error.field === "size" && error.code === "too_large") {
    return "Files must be 25 MB or less.";
  }
  return error.detail;
}

/**
 * Reserves an Attachment a Member is about to add to a Comment under this
 * Feedback, uploaded by their User, and returns the URL that takes the file.
 * Every Member who may write a Comment there may upload. The refusals are
 * the inbox's sentences, a full Attachment storage included.
 */
export async function createMemberAttachment(
  {
    feedbackId,
    filename,
    contentType,
    size,
    userId,
  }: CreateMemberAttachmentInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const actor = { kind: "user", userId } as const;
  const { organizationId } = await authorizeFeedbackWrite(db, feedbackId, {
    actor,
  });

  const [error] = attachmentFileErrors({ filename, contentType, size });
  if (error) throw new BadRequestError(toMemberSentence(error));

  const result = await createAttachment(
    { organizationId, filename, contentType, size, uploader: actor },
    db,
  );
  if (result.storageFull) {
    throw new ForbiddenError(ATTACHMENT_STORAGE_FULL_SENTENCE);
  }
  return { attachmentId: result.attachment.id, uploadUrl: result.uploadUrl };
}
