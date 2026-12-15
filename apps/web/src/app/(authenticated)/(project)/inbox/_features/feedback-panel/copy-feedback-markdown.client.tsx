"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";

type CopyFeedbackMarkdownProps = {
  projectId: string;
  feedbackId: string;
};

export function CopyFeedbackMarkdown({
  projectId,
  feedbackId,
}: CopyFeedbackMarkdownProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const copyMutation = useMutation({
    mutationFn: async () => {
      // Always the current document: the steps may have been derived since.
      const markdown = queryClient.fetchQuery({
        ...trpc.authenticated.projects.feedback.getMarkdown.queryOptions({
          projectId,
          feedbackId,
        }),
        staleTime: 0,
      });
      const [fetched, copied] = await Promise.allSettled([
        markdown,
        writeToClipboard(markdown),
      ]);
      if (fetched.status === "rejected") {
        throw new Error(getErrorMessage(fetched.reason));
      }
      if (copied.status === "rejected") {
        throw new Error("Could not copy the markdown to the clipboard.");
      }
    },
    onSuccess: () => toast.success("Markdown copied."),
    onError: (error) => toast.error(error.message),
  });

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={copyMutation.isPending}
      onClick={() => copyMutation.mutate()}
    >
      <Copy className="size-3.5" />
      Copy markdown
    </Button>
  );
}
