"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";

type CopyReviewerLinkButtonProps = {
  reviewerId: string;
};

export function CopyReviewerLinkButton({
  reviewerId,
}: CopyReviewerLinkButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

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
    <Button
      variant="ghost"
      size="sm"
      disabled={copyMutation.isPending}
      onClick={() => copyMutation.mutate()}
    >
      <Copy className="size-4" />
      Copy link
    </Button>
  );
}
