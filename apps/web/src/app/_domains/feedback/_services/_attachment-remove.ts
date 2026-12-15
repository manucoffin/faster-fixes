import { BadRequestError } from "@/server/errors/domain-errors";
import type { Prisma } from "@workspace/db/types";

import type { Actor } from "../_types/actor";
import { toActivityEntryRow } from "../_helpers/activity-actor";
import type { AttachmentFile } from "@/server/storage/attachment-files";

type RemoveFeedbackAttachmentsInput = {
  feedbackId: string;
  attachmentIds: string[];
  actor: Actor;
  /** The Actor's name, kept on each Activity entry. */
  actorName: string;
};

/**
 * Removes Attachments of the Feedback itself inside the caller's transaction,
 * which already decided the Actor may edit that Feedback. Every id must be an
 * Attachment of this Feedback, not of one of its Comments, or nothing is
 * removed. Each removal writes a `feedback.attachment_removed` entry. Returns
 * the files to free once the transaction is committed.
 */
export async function removeFeedbackAttachments(
  tx: Pick<Prisma.TransactionClient, "attachment" | "activityEntry">,
  {
    feedbackId,
    attachmentIds,
    actor,
    actorName,
  }: RemoveFeedbackAttachmentsInput,
): Promise<AttachmentFile[]> {
  const ids = [...new Set(attachmentIds)];
  if (ids.length === 0) return [];

  const rows = await tx.attachment.findMany({
    where: { id: { in: ids }, feedbackId },
    select: { id: true, organizationId: true, assetId: true, filename: true },
  });
  if (rows.length !== ids.length) {
    throw new BadRequestError("Attachment not found.");
  }

  await tx.attachment.deleteMany({
    where: { id: { in: ids }, feedbackId },
  });
  await tx.activityEntry.createMany({
    data: rows.map((row) => ({
      feedbackId,
      ...toActivityEntryRow(
        "feedback.attachment_removed",
        { filename: row.filename, parent: "feedback" },
        actor,
        actorName,
      ),
    })),
  });

  return rows;
}
