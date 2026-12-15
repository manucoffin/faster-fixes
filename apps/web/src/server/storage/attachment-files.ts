import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { deleteStorageObjects } from "./objects";

// S3 accepts at most 1000 keys in one DeleteObjects request.
const DELETE_BATCH_SIZE = 1000;

type AttachmentFilesDb = Pick<typeof prisma, "attachment" | "asset">;

/** Where an Attachment's file is stored: one key per Attachment, never reused. */
export function getAttachmentObjectKey(attachment: {
  organizationId: string;
  id: string;
}) {
  return `attachments/${attachment.organizationId}/${attachment.id}/file`;
}

/** What it takes to free an Attachment's file once its row is gone. */
export type AttachmentFile = {
  id: string;
  organizationId: string;
  assetId: string | null;
};

const attachmentFileSelect = {
  id: true,
  organizationId: true,
  assetId: true,
} satisfies Prisma.AttachmentSelect;

/** The Attachments of the matching Feedback and of their Comments. */
export function attachmentsUnderFeedback(
  feedback: Prisma.FeedbackWhereInput,
): Prisma.AttachmentWhereInput {
  return { OR: [{ feedback }, { comment: { feedback } }] };
}

/**
 * The files of the Attachments a deletion is about to take with it. The
 * database cascades the Attachment rows with their parent but keeps their
 * Assets and stored files, so these are read first and freed once it is gone.
 */
export function findAttachmentFiles(
  db: AttachmentFilesDb,
  where: Prisma.AttachmentWhereInput,
): Promise<AttachmentFile[]> {
  return db.attachment.findMany({ where, select: attachmentFileSelect });
}

/**
 * Frees the stored files and Asset rows of Attachments whose row is gone. An
 * Attachment still stored (its parent restored or attached since the read) is
 * skipped, file included. Storage is best effort: a failure is logged and the
 * Asset rows still go.
 */
export async function freeAttachmentFiles(
  files: AttachmentFile[],
  db: AttachmentFilesDb = prisma,
) {
  if (files.length === 0) return;

  const kept = await db.attachment.findMany({
    where: { id: { in: files.map((file) => file.id) } },
    select: { id: true },
  });
  const keptIds = new Set(kept.map((row) => row.id));
  const gone = files.filter((file) => !keptIds.has(file.id));
  if (gone.length === 0) return;

  // The key is derived from the row, so an `uploading` Attachment, which has
  // no Asset yet, still has its file freed when the `PUT` went through.
  const keys = gone.map(getAttachmentObjectKey);
  for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
    await deleteObjects(keys.slice(start, start + DELETE_BATCH_SIZE));
  }

  const assetIds = gone
    .map((file) => file.assetId)
    .filter((id): id is string => id !== null);
  if (assetIds.length > 0) {
    await db.asset.deleteMany({ where: { id: { in: assetIds } } });
  }
}

async function deleteObjects(keys: string[]) {
  try {
    const { errors } = await deleteStorageObjects(keys);
    for (const error of errors) {
      console.error(
        `Failed to delete storage object (key=${error.key}): ${error.code} ${error.message}`,
      );
    }
  } catch (error) {
    console.error(`Failed to delete ${keys.length} storage objects:`, error);
  }
}
