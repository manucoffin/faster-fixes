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
  /** An image above 4 MB, downscaled before it uploads. */
  resize: boolean;
};

type PickLabels = Pick<
  Labels,
  | "attachmentLimitReached"
  | "attachmentTypeRefused"
  | "attachmentTooLarge"
  | "attachmentFailed"
  | "attachmentGifTooLarge"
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
    const oversized = file.size > WIDGET_ATTACHMENT_MAX_SIZE;
    if (!contentType) {
      refusal = labels.attachmentTypeRefused(file.name);
    } else if (oversized && !isResizable(contentType)) {
      refusal =
        contentType === "image/gif"
          ? labels.attachmentGifTooLarge(file.name)
          : labels.attachmentTooLarge(file.name);
    } else if (file.size < 1 || file.name.length > FILENAME_MAX_LENGTH) {
      refusal = labels.attachmentFailed(file.name);
    } else if (taken + accepted.length >= ATTACHMENTS_PER_PARENT) {
      refusal = labels.attachmentLimitReached;
    } else {
      accepted.push({ file, contentType, resize: oversized });
    }
  }

  return { accepted, refusal };
}

// A GIF is never resized: redrawing it would drop its animation.
function isResizable(contentType: AttachmentContentType) {
  return contentType.startsWith("image/") && contentType !== "image/gif";
}

// Bytes follow the area, so each side shrinks by the square root of the
// excess, with a margin since a JPEG's size is not exact; each attempt that
// still does not fit shrinks further. The longest side stays within what
// every browser's canvas can draw.
const RESIZE_MARGIN = 0.9;
const RESIZE_STEP = 0.75;
const RESIZE_ATTEMPTS = 5;
const RESIZE_MAX_SIDE = 4096;

/**
 * The dimensions to redraw an image at, for the given attempt from 0, or
 * `null` once there is no attempt left or nothing left to draw.
 */
export function getResizeTarget(
  image: { width: number; height: number; size: number },
  attempt: number,
) {
  if (attempt >= RESIZE_ATTEMPTS) return null;
  const scale =
    Math.min(
      RESIZE_MAX_SIDE / Math.max(image.width, image.height),
      Math.sqrt(WIDGET_ATTACHMENT_MAX_SIZE / image.size) * RESIZE_MARGIN,
    ) *
    RESIZE_STEP ** attempt;
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** The name of a resized image, re-encoded as JPEG: `photo.png` becomes `photo.jpg`. */
export function toJpegName(filename: string) {
  const dot = filename.lastIndexOf(".");
  return `${dot === -1 ? filename : filename.slice(0, dot)}.jpg`;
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
