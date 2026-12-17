import type { FeedbackAttachment } from "@fasterfixes/core";

import { formatExtensionBadge, formatFileSize } from "../attachment-format.js";

// The image types of the closed list, all of which a browser draws.
const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export type AttachmentTile =
  | {
      kind: "image";
      src: string;
      extension: string;
      name: string;
      title: string;
    }
  | {
      kind: "file";
      href: string;
      extension: string;
      name: string;
      title: string;
    };

/**
 * What a read-only tile of the panel shows for an Attachment: an image as its
 * picture, opened full size on a click; any other file as its extension and
 * name, downloaded in a new tab. `asFile` describes an image whose picture
 * failed or was refused by the site's policy, shown as its extension.
 */
export function describeAttachmentTile(
  attachment: FeedbackAttachment,
  asFile = false,
): AttachmentTile {
  const extension = formatExtensionBadge(attachment.filename);
  const name = attachment.filename;
  const title = `${name}, ${formatFileSize(attachment.size)}`;
  if (!asFile && IMAGE_TYPES.has(attachment.contentType.toLowerCase())) {
    return { kind: "image", src: attachment.url, extension, name, title };
  }
  return { kind: "file", href: attachment.url, extension, name, title };
}
