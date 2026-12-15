import { WIDGET_ATTACHMENT_MAX_SIZE } from "@fasterfixes/core";

import { getResizeTarget, toJpegName } from "./pick.js";

const JPEG_QUALITY = 0.85;

/** Redraws an image at the given size and encodes it as JPEG. */
async function encodeAsJpeg(
  document: Document,
  bitmap: ImageBitmap,
  { width, height }: { width: number; height: number },
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  // JPEG has no transparency: a PNG's clear pixels would turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
}

/**
 * Redraws an image smaller and re-encodes it as JPEG until it fits the
 * Widget's 4 MB. Never rejects: an image that cannot be read or brought under
 * the cap resolves to `null`.
 */
export async function resizeImage(document: Document, file: File) {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const image = {
      width: bitmap.width,
      height: bitmap.height,
      size: file.size,
    };
    for (let attempt = 0; ; attempt++) {
      const target = getResizeTarget(image, attempt);
      if (!target) return null;
      const blob = await encodeAsJpeg(document, bitmap, target);
      if (blob && blob.size <= WIDGET_ATTACHMENT_MAX_SIZE) {
        return new File([blob], toJpegName(file.name), { type: "image/jpeg" });
      }
    }
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
