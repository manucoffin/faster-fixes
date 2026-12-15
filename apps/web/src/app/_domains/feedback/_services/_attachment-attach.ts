import { BadRequestError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { AttachmentNotAttachableError } from "../_helpers/attachment-refusal";
import { ATTACHMENTS_PER_PARENT } from "../_helpers/attachment-types";
import { type AttachmentUploader, uploaderWhere } from "./_attachment-read";

// The rules of attaching, shared by every transport that creates or edits a
// parent: five at most, each attached once, and only by its uploader.

type AttachInput = {
  attachmentIds: string[];
  uploader: AttachmentUploader;
  /** The Organization of the parent: an upload of another one does not exist. */
  organizationId: string;
};

/**
 * Checks every id may be attached by this uploader, before anything is
 * written, and throws for the first that may not. An id that is unknown,
 * belongs to another uploader or Organization, or repeats in the list is
 * refused as such.
 */
export async function assertAttachable(
  db: Pick<typeof prisma, "attachment">,
  { attachmentIds, uploader, organizationId }: AttachInput,
) {
  if (attachmentIds.length > ATTACHMENTS_PER_PARENT) {
    throw new BadRequestError(
      `You can attach up to ${ATTACHMENTS_PER_PARENT} files.`,
    );
  }
  if (attachmentIds.length === 0) return;

  const rows = await db.attachment.findMany({
    where: {
      id: { in: attachmentIds },
      organizationId,
      ...uploaderWhere(uploader),
    },
    select: { id: true, state: true, feedbackId: true, commentId: true },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));

  attachmentIds.forEach((id, index) => {
    const row = byId.get(id);
    if (!row) {
      throw new AttachmentNotAttachableError("attachment_not_found", index);
    }
    if (attachmentIds.indexOf(id) !== index) {
      throw new AttachmentNotAttachableError(
        "attachment_already_attached",
        index,
      );
    }
    if (row.state !== "ready") {
      throw new AttachmentNotAttachableError("attachment_not_ready", index);
    }
    if (row.feedbackId !== null || row.commentId !== null) {
      throw new AttachmentNotAttachableError(
        "attachment_already_attached",
        index,
      );
    }
  });
}

/**
 * Attaches the checked ids to `parent` inside the parent's transaction. The
 * update is guarded again, so two requests racing for one id cannot both
 * take it: the loser's transaction is rolled back.
 */
export async function attachAttachments(
  tx: Pick<Prisma.TransactionClient, "attachment">,
  {
    attachmentIds,
    uploader,
    organizationId,
    parent,
  }: AttachInput & { parent: { commentId: string } | { feedbackId: string } },
) {
  if (attachmentIds.length === 0) return;

  const { count } = await tx.attachment.updateMany({
    where: {
      id: { in: attachmentIds },
      organizationId,
      state: "ready",
      feedbackId: null,
      commentId: null,
      ...uploaderWhere(uploader),
    },
    data: parent,
  });
  if (count !== attachmentIds.length) {
    throw new AttachmentNotAttachableError("attachment_already_attached", 0);
  }
}
