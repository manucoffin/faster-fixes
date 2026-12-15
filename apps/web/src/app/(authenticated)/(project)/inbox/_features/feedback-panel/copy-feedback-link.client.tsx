"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";

type CopyFeedbackLinkProps = {
  feedbackId: string;
  /** The Feedback link of a page, or the Share link of a Video. */
  kind: "feedback" | "share";
};

const LABELS = {
  feedback: {
    action: "Copy Feedback link",
    copied: "Feedback link copied.",
    failed: "Could not copy the Feedback link to the clipboard.",
  },
  share: {
    action: "Copy Share link",
    copied: "Share link copied.",
    failed: "Could not copy the Share link to the clipboard.",
  },
} as const;

export function CopyFeedbackLink({ feedbackId, kind }: CopyFeedbackLinkProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const labels = LABELS[kind];

  const copyMutation = useMutation({
    mutationFn: async () => {
      const procedures = trpc.authenticated.projects.feedback;
      // Always the current link: "New link" may have replaced it.
      const url = queryClient
        .fetchQuery({
          ...(kind === "share"
            ? procedures.getShareLink.queryOptions({ feedbackId })
            : procedures.getFeedbackLink.queryOptions({ feedbackId })),
          staleTime: 0,
        })
        .then((link) => link.url);
      const [fetched, copied] = await Promise.allSettled([
        url,
        writeToClipboard(url),
      ]);
      if (fetched.status === "rejected") {
        throw new Error(getErrorMessage(fetched.reason));
      }
      if (copied.status === "rejected") {
        throw new Error(labels.failed);
      }
    },
    onSuccess: () => toast.success(labels.copied),
    onError: (error) => toast.error(error.message),
  });

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      // Keeps the column header the height of its title.
      className="-my-1 h-7"
      disabled={copyMutation.isPending}
      onClick={() => copyMutation.mutate()}
    >
      <Link2 className="size-3.5" />
      {labels.action}
    </Button>
  );
}
