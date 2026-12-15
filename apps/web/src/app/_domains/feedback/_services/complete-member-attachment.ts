import { BadRequestError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import type { AttachmentLink } from "../_types/attachment-link";
import { completeAttachment } from "./complete-attachment";
import type { CompleteMemberAttachmentInput } from "./complete-member-attachment.schema";

/** Signed like the conversation read, since the inbox reads it again as it is used. */
const INBOX_ATTACHMENT_URL_EXPIRES_IN = 3600;

/**
 * Completes an upload a Member started: the Attachment becomes `ready` once
 * its content matches its type, and is returned as a chip draws it. To any
 * other User it does not exist. Content that does not match removes it.
 */
export async function completeMemberAttachment(
  { attachmentId, userId }: CompleteMemberAttachmentInput & { userId: string },
  db: typeof prisma = prisma,
): Promise<AttachmentLink> {
  try {
    const ready = await completeAttachment(
      {
        attachmentId,
        uploader: { kind: "user", userId },
        urlExpiresIn: INBOX_ATTACHMENT_URL_EXPIRES_IN,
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
      throw new BadRequestError("The file does not match its type.");
    }
    throw error;
  }
}
