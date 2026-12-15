import { formatBytes } from "@/app/_domains/video";

import type { AttachmentRead } from "../_services/_attachment-read";

export type MarkdownAttachment = Pick<
  AttachmentRead,
  "filename" | "contentType" | "size" | "url"
>;

/**
 * One Markdown list item per Attachment: its name, linked to its signed read
 * when it has one, its type and its size.
 */
export function formatAttachmentLines(attachments: MarkdownAttachment[]) {
  return attachments.map(({ filename, contentType, size, url }) => {
    const name = url ? `[${filename}](${url})` : filename;
    return `- ${name} · ${contentType} · ${formatBytes(size)}`;
  });
}

/** The Attachments of a Feedback as a Markdown section; empty without any. */
export function formatAttachmentsMarkdown(attachments: MarkdownAttachment[]) {
  if (attachments.length === 0) return "";
  return ["## Attachments", "", ...formatAttachmentLines(attachments)].join(
    "\n",
  );
}
