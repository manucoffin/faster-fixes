"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Info } from "lucide-react";

type ReviewerLinkUnavailableNoteProps = {
  /** The Reviewer's token is the secret their browser made on an Open origin. */
  fromOpenOrigin: boolean;
};

/** Stands in for "Copy link" when the Reviewer token cannot be rebuilt. */
export function ReviewerLinkUnavailableNote({
  fromOpenOrigin,
}: ReviewerLinkUnavailableNoteProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline-flex items-center gap-1.5 px-2 text-sm text-muted-foreground"
        >
          <Info className="size-4" />
          Link unavailable
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {fromOpenOrigin
          ? "This reviewer came from an open origin and has no link. Use New link to create one."
          : "This link was created before links could be copied again. It still works. Use New link to get one you can copy."}
      </TooltipContent>
    </Tooltip>
  );
}
