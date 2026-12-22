import { prisma } from "@workspace/db";

import type { AttachmentLink } from "../_types/attachment-link";
import { parentAttachmentsSelect, toAttachmentLinks } from "./_attachment-read";
import { REVIEWER_ATTACHMENT_URL_EXPIRES_IN } from "./_reviewer-reply";

/**
 * The `ready` Attachments of a Reply a Reviewer just posted, signed as a page
 * reads them, so the page can draw the Reply without reading everything again.
 */
export async function listReviewerReplyAttachments(
  { commentId }: { commentId: string },
  db: Pick<typeof prisma, "attachment"> = prisma,
): Promise<AttachmentLink[]> {
  const rows = await db.attachment.findMany({
    ...parentAttachmentsSelect,
    where: { ...parentAttachmentsSelect.where, commentId },
  });
  return toAttachmentLinks(rows, REVIEWER_ATTACHMENT_URL_EXPIRES_IN);
}

export type ListReviewerReplyAttachmentsOutput = Awaited<
  ReturnType<typeof listReviewerReplyAttachments>
>;
