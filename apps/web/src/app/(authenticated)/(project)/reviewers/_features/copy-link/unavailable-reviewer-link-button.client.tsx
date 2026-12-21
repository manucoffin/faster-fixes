"use client";

import { Button } from "@workspace/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Copy } from "lucide-react";

type UnavailableReviewerLinkButtonProps = {
  /** The Reviewer's token is the secret their browser made on an Open origin. */
  fromOpenOrigin: boolean;
};

/** Stands in for "Copy link" when the Reviewer token cannot be rebuilt. */
export function UnavailableReviewerLinkButton({
  fromOpenOrigin,
}: UnavailableReviewerLinkButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Not `disabled`: hover and focus must still reach the tooltip. */}
        <Button
          variant="ghost"
          size="sm"
          aria-disabled
          className="cursor-default opacity-50"
        >
          <Copy className="size-4" />
          Copy link
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {fromOpenOrigin
          ? "This reviewer came from an open origin and has no link. Use New link in the menu to create one."
          : "This link was created before links could be copied again. It still works. Use New link in the menu to get one you can copy."}
      </TooltipContent>
    </Tooltip>
  );
}
