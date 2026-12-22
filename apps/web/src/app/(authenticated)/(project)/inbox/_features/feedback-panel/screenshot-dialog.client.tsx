"use client";

import { type ReactNode, useState } from "react";
import { ImageViewerDialog } from "@/app/_domains/feedback/_components/image-viewer-dialog.client";
import { SelectionFrameSwitch } from "./selection-frame-switch.client";

type ScreenshotDialogProps = {
  src: string;
  /** What the Reviewer marked, drawn over the image; the switch hides it. */
  overlay: ReactNode;
  /** Pinned to a corner of the image whatever the switch says. */
  badge?: ReactNode;
};

export function ScreenshotDialog({
  src,
  overlay,
  badge,
}: ScreenshotDialogProps) {
  const [isFrameShown, setIsFrameShown] = useState(true);
  const hasOverlay = overlay !== null && overlay !== undefined;
  const visibleOverlay = hasOverlay && isFrameShown ? overlay : null;

  return (
    <div className="flex flex-col gap-2">
      {hasOverlay && (
        <SelectionFrameSwitch
          checked={isFrameShown}
          onCheckedChange={setIsFrameShown}
        />
      )}
      <ImageViewerDialog
        src={src}
        alt="Feedback screenshot"
        title="Screenshot preview"
        description="Full-size feedback screenshot"
        trigger={
          <button type="button" className="relative cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element -- screenshots come from the deployment's own storage host, which is not in the static remotePatterns allowlist */}
            <img
              src={src}
              alt="Feedback screenshot"
              className="w-full rounded-md border"
            />
            {visibleOverlay}
            {badge}
          </button>
        }
        toolbar={
          hasOverlay && (
            <SelectionFrameSwitch
              checked={isFrameShown}
              onCheckedChange={setIsFrameShown}
              className="shrink-0 px-4 py-3 pr-12"
            />
          )
        }
        overlay={
          <>
            {visibleOverlay}
            {badge}
          </>
        }
      />
    </div>
  );
}
