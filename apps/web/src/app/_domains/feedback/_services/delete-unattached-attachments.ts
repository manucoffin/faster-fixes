import { prisma } from "@workspace/db";

import { freeAttachmentFiles } from "@/server/storage/attachment-files";

const UNATTACHED_AFTER_MS = 24 * 60 * 60 * 1000;

// One run frees one DeleteObjects request's worth of files; a larger backlog
// drains over the following hourly runs.
const BATCH_SIZE = 1000;

/**
 * Deletes every Attachment left without a parent for more than a day,
 * `uploading` or `ready` (a closed tab, a Feedback never sent, an upload never
 * named), so it stops counting toward Attachment storage. The rows go first,
 * then the files on a best effort.
 */
export async function deleteUnattachedAttachments(
  now: Date,
  db: typeof prisma = prisma,
) {
  const where = {
    feedbackId: null,
    commentId: null,
    createdAt: { lte: new Date(now.getTime() - UNATTACHED_AFTER_MS) },
  };

  const attachments = await db.attachment.findMany({
    where,
    select: { id: true, organizationId: true, assetId: true },
    orderBy: { createdAt: "asc" },
    take: BATCH_SIZE,
  });

  if (attachments.length === 0) return { deleted: 0 };

  // Re-applies the filter so an Attachment attached since the read is kept,
  // and `freeAttachmentFiles` keeps its file with it.
  const { count } = await db.attachment.deleteMany({
    where: { ...where, id: { in: attachments.map((row) => row.id) } },
  });
  await freeAttachmentFiles(attachments, db);

  return { deleted: count };
}
