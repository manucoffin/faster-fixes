import { BadRequestError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import type { AttachmentLink } from "../_types/attachment-link";
import { REVIEWER_ATTACHMENT_URL_EXPIRES_IN } from "./_reviewer-reply";
import { completeAttachment } from "./complete-attachment";

/**
 * Completes an upload a Reviewer started: the Attachment becomes `ready` once
 * its content matches its type, and is returned as a chip draws it. To any
 * other uploader it does not exist. Content that does not match removes it,
 * refused with the neutral sentence a Reviewer reads.
 */
export async function completeReviewerAttachment(
  { attachmentId, reviewerId }: { attachmentId: string; reviewerId: string },
  db: typeof prisma = prisma,
): Promise<AttachmentLink> {
  try {
    const ready = await completeAttachment(
      {
        attachmentId,
        uploader: { kind: "reviewer", reviewerId },
        urlExpiresIn: REVIEWER_ATTACHMENT_URL_EXPIRES_IN,
      },
      db,
    );
    return {
      id: ready.id,
      filename: ready.filename,
      contentType: ready.contentType,
      size: ready.size,
      url: ready.url ?? "",
    };
  } catch (error) {
    if (error instanceof BadRequestError) {
      throw new BadRequestError("The file could not be added.");
    }
    throw error;
  }
}
