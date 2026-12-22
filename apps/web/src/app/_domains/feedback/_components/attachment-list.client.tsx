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

// The Attachments of a Feedback or a Comment, one square tile each: an image
// opens full size, any other file downloads. Every link is a signed read the
// storage serves as a download, so no file ever opens in the page. Shared by
// the inbox, the Feedback page and the Share link page.
export function AttachmentList({
  attachments,
  className,
  renderActions,
}: AttachmentListProps) {
  if (attachments.length === 0) return null;
  const { images, files } = splitAttachmentsForDisplay(attachments);

  return (
    <ul
      className={cn(
        // As many as fit, each wide enough to read a filename on.
        "grid w-full grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-1.5",
        className,
      )}
    >
      {images.map((image) => (
        <AttachmentTile key={image.id} actions={renderActions?.(image)}>
          <AttachmentImage image={image} />
        </AttachmentTile>
      ))}
      {files.map((file) => (
        <AttachmentTile key={file.id} actions={renderActions?.(file)}>
          <AttachmentFile file={file} />
        </AttachmentTile>
      ))}
    </ul>
  );
}

type AttachmentTileProps = {
  actions: React.ReactNode;
  children: React.ReactNode;
};

function AttachmentTile({ actions, children }: AttachmentTileProps) {
  return (
    <li className="relative aspect-square min-w-0">
      {children}
      {actions && <div className="absolute top-1 right-1">{actions}</div>}
    </li>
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
          className="block size-full cursor-zoom-in overflow-hidden rounded-md border bg-muted"
          aria-label={`Open ${image.filename}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Attachments come from the deployment's own storage host, which is not in the static remotePatterns allowlist */}
          <img
            src={image.url}
            alt={image.filename}
            loading="lazy"
            className="size-full object-cover"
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

type AttachmentFileProps = {
  file: AttachmentLink;
};

function AttachmentFile({ file }: AttachmentFileProps) {
  return (
    <a
      href={file.url}
      download={file.filename}
      title={file.filename}
      className="flex size-full flex-col justify-between overflow-hidden rounded-md border bg-background p-2.5 text-left transition-colors hover:bg-muted/50"
    >
      {/* Leaves the corner to the menu. */}
      <span className="flex min-w-0 items-center gap-1.5 pr-6 text-xs text-muted-foreground">
        <FileText aria-hidden className="size-4 shrink-0" />
        <span className="truncate">{getAttachmentTypeLabel(file)}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="line-clamp-2 text-sm leading-snug font-medium [overflow-wrap:anywhere]">
          {file.filename}
        </span>
        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          {formatBytes(file.size)}
          <Download aria-hidden className="size-3.5 shrink-0" />
        </span>
      </span>
    </a>
  );
}
