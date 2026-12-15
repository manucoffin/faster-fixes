import {
  ATTACHMENTS_PER_PARENT,
  getAttachmentContentType,
  WIDGET_ATTACHMENT_MAX_SIZE,
} from "@fasterfixes/core";
import type { AttachmentContentType, Labels } from "@fasterfixes/core";

// The server's limit on a file name, refused here rather than after the upload.
const FILENAME_MAX_LENGTH = 255;

export type PickedAttachment<T> = {
  file: T;
  contentType: AttachmentContentType;
};

type PickLabels = Pick<
  Labels,
  | "attachmentLimitReached"
  | "attachmentTypeRefused"
  | "attachmentTooLarge"
  | "attachmentFailed"
>;

/**
 * Splits a pick into the files to upload and the sentence for the last one
 * refused, `null` when none was: a refused file never costs the others their
 * place. `taken` counts the chips already in the form.
 */
export function pickAttachments<T extends { name: string; size: number }>(
  files: T[],
  { taken, labels }: { taken: number; labels: PickLabels },
) {
  const accepted: PickedAttachment<T>[] = [];
  let refusal: string | null = null;

  for (const file of files) {
    const contentType = getAttachmentContentType(file.name);
    if (!contentType) {
      refusal = labels.attachmentTypeRefused(file.name);
    } else if (file.size > WIDGET_ATTACHMENT_MAX_SIZE) {
      // An image is resized to fit rather than refused, once the Widget can.
      refusal = contentType.startsWith("image/")
        ? labels.attachmentFailed(file.name)
        : labels.attachmentTooLarge(file.name);
    } else if (file.size < 1 || file.name.length > FILENAME_MAX_LENGTH) {
      refusal = labels.attachmentFailed(file.name);
    } else if (taken + accepted.length >= ATTACHMENTS_PER_PARENT) {
      refusal = labels.attachmentLimitReached;
    } else {
      accepted.push({ file, contentType });
    }
  }

  return { accepted, refusal };
}

/** A size in decimal units, as the caps are written: "512 B", "84 KB", "3.2 MB". */
export function formatFileSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 999_500) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** The extension in capitals, shown in place of a thumbnail. */
export function formatExtensionBadge(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot + 1, dot + 5).toUpperCase();
}
