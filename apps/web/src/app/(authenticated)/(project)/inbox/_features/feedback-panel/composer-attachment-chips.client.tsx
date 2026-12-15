"use client";

import { formatBytes } from "@/app/_domains/video";
import { Button } from "@workspace/ui/components/button";
import { Progress } from "@workspace/ui/components/progress";
import { X } from "lucide-react";
import type { ComposerChip } from "./use-composer-attachments";

type ComposerAttachmentChipsProps = {
  chips: ComposerChip[];
  refusal: string | null;
  onRemove: (key: string) => void;
};

// The files a Comment will carry, each removable until it is posted, and the
// last refusal under them.
export function ComposerAttachmentChips({
  chips,
  refusal,
  onRemove,
}: ComposerAttachmentChipsProps) {
  if (chips.length === 0 && !refusal) return null;

  return (
    <div className="flex flex-col gap-1.5">
      {chips.length > 0 && (
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {chips.map((chip) => (
            <li
              key={chip.key}
              className="flex min-w-0 items-center gap-2 rounded-md border bg-muted/40 p-1.5"
            >
              <ChipThumbnail chip={chip} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-xs font-medium">
                  {chip.filename}
                </span>
                {chip.state === "uploading" ? (
                  <Progress
                    value={Math.round(chip.progress * 100)}
                    aria-label={`Uploading ${chip.filename}`}
                    className="h-1"
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(chip.size)}
                  </span>
                )}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                aria-label={`Remove ${chip.filename}`}
                onClick={() => onRemove(chip.key)}
              >
                <X className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {refusal && (
        <p role="status" className="text-xs text-destructive">
          {refusal}
        </p>
      )}
    </div>
  );
}

type ChipThumbnailProps = {
  chip: ComposerChip;
};

function ChipThumbnail({ chip }: ChipThumbnailProps) {
  if (chip.previewUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a local object URL of the picked file, which next/image cannot load
      <img
        src={chip.previewUrl}
        alt=""
        className="size-9 shrink-0 rounded object-cover"
      />
    );
  }
  const extension = chip.filename.split(".").at(-1)?.toUpperCase() ?? "";
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded bg-background text-[10px] font-semibold text-muted-foreground">
      {extension}
    </span>
  );
}
