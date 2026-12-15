"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Info } from "lucide-react";

/** Stands in for "Copy link" when the Reviewer token cannot be rebuilt. */
export function ReviewerLinkUnavailableNote() {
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
        This link was created before links could be copied again. It still
        works. Use New link to get one you can copy.
      </TooltipContent>
    </Tooltip>
  );
}
