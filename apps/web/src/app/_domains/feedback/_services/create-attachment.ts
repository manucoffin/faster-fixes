import { BadRequestError } from "@/server/errors/domain-errors";
import { getStorageObjectUploadUrl } from "@/server/storage/objects";
import { prisma } from "@workspace/db";

import { attachmentFileErrors } from "../_helpers/attachment-types";
import {
  type AttachmentUploader,
  attachmentReadSelect,
  getAttachmentObjectKey,
  toAttachmentRead,
  toUploaderColumns,
} from "./_attachment-read";

/** How long the upload URL takes its one `PUT`. */
export const ATTACHMENT_UPLOAD_URL_EXPIRES_IN = 15 * 60;

/**
 * Reserves an Attachment in the `uploading` state for a file the uploader
 * declared, and returns the URL that takes exactly that file: one `PUT` of the
 * declared type and size within 15 minutes. The declaration is checked against
 * the closed list and the caps first, and nothing is reserved when it fails.
 */
export async function createAttachment(
  {
    organizationId,
    filename,
    contentType,
    size,
    uploader,
  }: {
    organizationId: string;
    filename: string;
    contentType: string;
    size: number;
    uploader: AttachmentUploader;
  },
  db: typeof prisma = prisma,
  now: Date = new Date(),
) {
  const [error] = attachmentFileErrors({ filename, contentType, size });
  if (error) throw new BadRequestError(error.detail);

  const row = await db.attachment.create({
    data: {
      organizationId,
      filename,
      contentType,
      size,
      state: "uploading",
      ...toUploaderColumns(uploader),
    },
    select: attachmentReadSelect,
  });

  const uploadUrl = await getStorageObjectUploadUrl(
    { key: getAttachmentObjectKey(row) },
    { contentType, size },
    ATTACHMENT_UPLOAD_URL_EXPIRES_IN,
  );

  return {
    attachment: toAttachmentRead(row),
    uploadUrl,
    uploadUrlExpiresAt: new Date(
      now.getTime() + ATTACHMENT_UPLOAD_URL_EXPIRES_IN * 1000,
    ),
  };
}
