"use client";

import {
  getAttachmentTypeLabel,
  splitAttachmentsForDisplay,
} from "@/app/_domains/feedback/_helpers/attachment-display";
import { formatBytes } from "@/app/_domains/video";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { Download, FileText } from "lucide-react";
import type * as React from "react";
import type { AttachmentLink } from "../_types/attachment-link";
import { ImageViewerDialog } from "./image-viewer-dialog.client";

type AttachmentListProps = {
  attachments: AttachmentLink[];
  className?: string;
  /** A menu drawn on each Attachment, for a reader who may act on it. */
  renderActions?: (attachment: AttachmentLink) => React.ReactNode;
};

// The Attachments of a Feedback or a Comment: images as previews that open
// full size, any other file as a row. Every link is a signed read the storage
// serves as a download, so no file ever opens in the page. Shared by the
// inbox, the Feedback page and the Share link page.
export function AttachmentList({
  attachments,
  className,
  renderActions,
}: AttachmentListProps) {
  if (attachments.length === 0) return null;
  const { images, files } = splitAttachmentsForDisplay(attachments);

  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-1.5">
          {images.map((image) => (
            <li key={image.id} className="relative">
              <AttachmentImage image={image} />
              {renderActions && (
                <div className="absolute top-1 right-1">
                  {renderActions(image)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-1.5">
              <AttachmentFileRow file={file} />
              {renderActions?.(file)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type AttachmentImageProps = {
  image: AttachmentLink;
};

function AttachmentImage({ image }: AttachmentImageProps) {
  return (
    <ImageViewerDialog
      src={image.url}
      alt={image.filename}
      title={image.filename}
      description="Full-size Attachment"
      trigger={
        <button
          type="button"
          className="block w-full cursor-zoom-in overflow-hidden rounded-md border bg-muted"
          aria-label={`Open ${image.filename}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Attachments come from the deployment's own storage host, which is not in the static remotePatterns allowlist */}
          <img
            src={image.url}
            alt={image.filename}
            loading="lazy"
            className="aspect-square w-full object-cover"
          />
        </button>
      }
      toolbar={
        <div className="flex shrink-0 items-center gap-3 px-4 py-3 pr-12">
          <span className="min-w-0 truncate text-sm font-medium">
            {image.filename}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatBytes(image.size)}
          </span>
          <Button asChild variant="outline" size="sm" className="ml-auto">
            <a href={image.url} download={image.filename}>
              <Download />
              Download
            </a>
          </Button>
        </div>
      }
    />
  );
}

type AttachmentFileRowProps = {
  file: AttachmentLink;
};

function AttachmentFileRow({ file }: AttachmentFileRowProps) {
  return (
    <a
      href={file.url}
      download={file.filename}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md border bg-background px-2.5 py-2 text-left transition-colors hover:bg-muted/50"
    >
      <FileText className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{file.filename}</span>
        <span className="text-xs text-muted-foreground">
          {getAttachmentTypeLabel(file)}, {formatBytes(file.size)}
        </span>
      </span>
      <Download aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}
