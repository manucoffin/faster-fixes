import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { getStorageBucket, getStorageProvider } from "@/server/storage/config";
import {
  deleteStorageObject,
  getStorageObjectStart,
} from "@/server/storage/objects";
import { prisma } from "@workspace/db";

import {
  ATTACHMENT_CONTENT_SAMPLE_SIZE,
  attachmentContentMatches,
} from "../_helpers/attachment-content";
import { isAttachmentContentType } from "../_helpers/attachment-types";
import {
  type AttachmentUploader,
  attachmentReadSelect,
  getAttachmentObjectKey,
  toSignedAttachmentRead,
  uploaderWhere,
} from "./_attachment-read";

/**
 * Completes an upload: the first bytes of the stored file are compared with
 * the declared type, and the file is recorded as the Attachment's Asset,
 * which becomes `ready`, with a signed read of its file valid `urlExpiresIn`
 * seconds. Called again on a `ready` Attachment, it answers the same. Only
 * the uploader completes it: to anyone else it does not exist. Content that does not match removes the file and the Attachment.
 */
export async function completeAttachment(
  {
    attachmentId,
    uploader,
    urlExpiresIn,
  }: {
    attachmentId: string;
    uploader: AttachmentUploader;
    urlExpiresIn: number;
  },
  db: typeof prisma = prisma,
) {
  const row = await db.attachment.findFirst({
    where: { id: attachmentId, ...uploaderWhere(uploader) },
    select: attachmentReadSelect,
  });
  if (!row) throw new NotFoundError("Attachment not found.");
  if (row.state === "ready") return toSignedAttachmentRead(row, urlExpiresIn);

  const key = getAttachmentObjectKey(row);
  const sample = await getStorageObjectStart(
    { key },
    ATTACHMENT_CONTENT_SAMPLE_SIZE,
  );
  if (!sample) {
    throw new ConflictError(
      "No file was sent to the upload URL yet. Send it with one `PUT`, then complete the upload.",
    );
  }

  if (
    !isAttachmentContentType(row.contentType) ||
    !attachmentContentMatches(row.contentType, sample, row.size)
  ) {
    await deleteStoredFile(key);
    await db.attachment.delete({ where: { id: row.id } });
    throw new BadRequestError(
      `The content of the file does not match its declared type, ${row.contentType}. The Attachment is deleted.`,
    );
  }

  const ready = await db.attachment.update({
    where: { id: row.id },
    data: {
      state: "ready",
      asset: {
        create: {
          key,
          bucket: getStorageBucket(),
          provider: getStorageProvider(),
          filename: row.filename,
          mimeType: row.contentType,
          size: BigInt(row.size),
        },
      },
    },
    select: attachmentReadSelect,
  });
  return toSignedAttachmentRead(ready, urlExpiresIn);
}

// Best-effort: the Attachment goes even when storage refuses, and the file is
// orphaned rather than kept under an id that answers `404`.
async function deleteStoredFile(key: string) {
  try {
    await deleteStorageObject({ key });
  } catch (error) {
    console.error(`Failed to delete storage object (key=${key}):`, error);
  }
}
