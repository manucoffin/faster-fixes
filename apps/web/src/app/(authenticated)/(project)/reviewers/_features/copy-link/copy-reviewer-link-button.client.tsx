"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { ButtonGroup } from "@workspace/ui/components/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ChevronDown, Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CopyReviewerLinkForUrlDialog } from "./copy-reviewer-link-for-url-dialog.client";

type CopyReviewerLinkButtonProps = {
  reviewerId: string;
};

export function CopyReviewerLinkButton({
  reviewerId,
}: CopyReviewerLinkButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [forUrlOpen, setForUrlOpen] = useState(false);

  const copyMutation = useMutation({
    mutationFn: async () => {
      // Always the current link: "New link" may have replaced it.
      const url = queryClient
        .fetchQuery({
          ...trpc.authenticated.projects.reviewer.getLink.queryOptions({
            reviewerId,
          }),
          staleTime: 0,
        })
        .then((link) => link.shareUrl);
      const [fetched, copied] = await Promise.allSettled([
        url,
        writeToClipboard(url),
      ]);
      if (fetched.status === "rejected") {
        throw new Error(getErrorMessage(fetched.reason));
      }
      if (copied.status === "rejected") {
        throw new Error("Could not copy the link to the clipboard.");
      }
    },
    onSuccess: () => toast.success("Link copied."),
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <ButtonGroup>
        <Button
          variant="ghost"
          size="sm"
          disabled={copyMutation.isPending}
          onClick={() => copyMutation.mutate()}
        >
          <Copy className="size-4" />
          Copy link
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="px-1.5"
              aria-label="More ways to copy the link"
            >
              <ChevronDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setForUrlOpen(true)}>
              <Link2 className="size-4" />
              Copy link for another URL
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>
      <CopyReviewerLinkForUrlDialog
        reviewerId={reviewerId}
        open={forUrlOpen}
        onOpenChange={setForUrlOpen}
      />
    </>
  );
}
