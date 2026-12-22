"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import type { ReactNode } from "react";

type ImageViewerDialogProps = {
  /** The button that opens the viewer, the image's small form. */
  trigger: ReactNode;
  src: string;
  alt: string;
  title: string;
  description: string;
  /** A row above the image, for the viewer's own controls. */
  toolbar?: ReactNode;
  /** Drawn over the full-size image, mapped onto its pixels. */
  overlay?: ReactNode;
};

// The full-size view of an image: the inbox's Screenshot and the image
// Attachments of every surface open in it.
export function ImageViewerDialog({
  trigger,
  src,
  alt,
  title,
  description,
  toolbar,
  overlay,
}: ImageViewerDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="flex h-[calc(100vh-2rem)] flex-col gap-0 overflow-auto rounded-none border-none p-0 sm:max-w-[calc(100%-2rem)]">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        {toolbar}
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {/* The wrapper shrinks to the image, so an overlay's percentages map onto its pixels. */}
          <div className="relative max-h-full max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- images come from the deployment's own storage host, which is not in the static remotePatterns allowlist */}
            <img
              src={src}
              alt={alt}
              className="block max-h-[calc(100vh-2rem-3rem)] max-w-full object-contain"
            />
            {overlay}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
