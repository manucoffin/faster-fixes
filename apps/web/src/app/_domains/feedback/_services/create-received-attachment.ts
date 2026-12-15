import { checkAttachmentStorage } from "@/server/auth/subscription";
import { BadRequestError } from "@/server/errors/domain-errors";
import { getStorageBucket, getStorageProvider } from "@/server/storage/config";
import {
  deleteStorageObject,
  putStorageObject,
} from "@/server/storage/objects";
import { prisma } from "@workspace/db";

import {
  ATTACHMENT_CONTENT_SAMPLE_SIZE,
  attachmentContentMatches,
} from "../_helpers/attachment-content";
import {
  attachmentFileErrors,
  isAttachmentContentType,
} from "../_helpers/attachment-types";
import {
  type AttachmentUploader,
  attachmentReadSelect,
  getAttachmentObjectKey,
  toSignedAttachmentRead,
  toUploaderColumns,
} from "./_attachment-read";

/**
 * Stores a file the server received whole, as the Widget sends it, and
 * returns it as a `ready` Attachment of its uploader, with a signed read
 * valid `urlExpiresIn` seconds. The file is checked against the closed list,
 * `maxSize` and its first bytes before anything is stored, and nothing is
 * stored when the Organization's Attachment storage has no room for it: the
 * answer then says so, for each transport to word its own refusal.
 */
export async function createReceivedAttachment(
  {
    organizationId,
    filename,
    contentType,
    body,
    maxSize,
    uploader,
    urlExpiresIn,
  }: {
    organizationId: string;
    filename: string;
    contentType: string;
    body: Buffer<ArrayBuffer>;
    maxSize: number;
    uploader: AttachmentUploader;
    urlExpiresIn: number;
  },
  db: typeof prisma = prisma,
) {
  const size = body.length;
  const [error] = attachmentFileErrors(
    { filename, contentType, size },
    maxSize,
  );
  if (error) throw new BadRequestError(error.detail);
  if (
    !isAttachmentContentType(contentType) ||
    !attachmentContentMatches(
      contentType,
      body.subarray(0, ATTACHMENT_CONTENT_SAMPLE_SIZE),
      size,
    )
  ) {
    throw new BadRequestError(
      `The content of the file does not match its declared type, ${contentType}.`,
    );
  }

  const reservation = await db.$transaction(async (tx) => {
    const storage = await checkAttachmentStorage(organizationId, size, tx);
    if (!storage.allowed) return null;
    return tx.attachment.create({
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
  });
  if (!reservation) return { storageFull: true as const };

  const key = getAttachmentObjectKey(reservation);
  try {
    await putStorageObject({ key, body, contentType });
    const ready = await db.attachment.update({
      where: { id: reservation.id },
      data: {
        state: "ready",
        asset: {
          create: {
            key,
            bucket: getStorageBucket(),
            provider: getStorageProvider(),
            filename,
            mimeType: contentType,
            size: BigInt(size),
          },
        },
      },
      select: attachmentReadSelect,
    });
    return {
      storageFull: false as const,
      attachment: await toSignedAttachmentRead(ready, urlExpiresIn),
    };
  } catch (storeError) {
    // Nothing half-stored stays: the row would hold storage it never used.
    await db.attachment
      .delete({ where: { id: reservation.id } })
      .catch(() => {});
    await deleteStorageObject({ key }).catch(() => {});
    throw storeError;
  }
}
