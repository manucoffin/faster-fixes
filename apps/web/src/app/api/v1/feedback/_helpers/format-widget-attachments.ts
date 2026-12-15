import type { AttachmentRead } from "@/app/_domains/feedback";

/** Signed like the Screenshot: the Widget reads its list again as it is used. */
export const WIDGET_ATTACHMENT_URL_EXPIRES_IN = 3600;

/** An Attachment as the Widget reads it: a signed download, nothing more. */
export function formatWidgetAttachment(attachment: AttachmentRead) {
  return {
    id: attachment.id,
    filename: attachment.filename,
    contentType: attachment.contentType,
    size: attachment.size,
    url: attachment.url,
  };
}

/**
 * The `attachments` field of a Feedback item, left out when it has none, so
 * the answer to a Widget that never sends a file stays what it was.
 */
export function formatWidgetAttachments(attachments: AttachmentRead[]) {
  return attachments.length > 0
    ? { attachments: attachments.map(formatWidgetAttachment) }
    : {};
}
