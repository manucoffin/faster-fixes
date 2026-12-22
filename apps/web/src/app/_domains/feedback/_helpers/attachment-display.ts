import type { AttachmentContentType } from "./attachment-types";

// How a surface draws an Attachment: only an image is previewed, any other
// file is a tile naming its kind.

const TYPE_LABELS: Record<AttachmentContentType, string> = {
  "image/png": "PNG image",
  "image/jpeg": "JPEG image",
  "image/webp": "WebP image",
  "image/gif": "GIF image",
  "application/pdf": "PDF",
  "text/plain": "Text",
  "text/csv": "CSV",
  "application/json": "JSON",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "Word",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "PowerPoint",
};

/** Whether an Attachment is previewed: the images of the closed list only. */
export function isImageAttachment({ contentType }: { contentType: string }) {
  return contentType.startsWith("image/") && contentType !== "image/svg+xml";
}

/** The kind of an Attachment as a reader names it, from the type the server recorded. */
export function getAttachmentTypeLabel({
  contentType,
}: {
  contentType: string;
}) {
  return Object.hasOwn(TYPE_LABELS, contentType)
    ? TYPE_LABELS[contentType as AttachmentContentType]
    : "File";
}

/** The images, shown first, apart from the other files, each in its order. */
export function splitAttachmentsForDisplay<T extends { contentType: string }>(
  attachments: T[],
) {
  return {
    images: attachments.filter((attachment) => isImageAttachment(attachment)),
    files: attachments.filter((attachment) => !isImageAttachment(attachment)),
  };
}
