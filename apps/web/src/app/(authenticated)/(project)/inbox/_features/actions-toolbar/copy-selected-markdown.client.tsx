"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";

type CopySelectedMarkdownProps = {
  projectId: string;
  feedbackIds: string[];
};

export function CopySelectedMarkdown({
  projectId,
  feedbackIds,
}: CopySelectedMarkdownProps) {
  const trpc = useTRPC();
  const readMarkdown = useMutation(
    trpc.authenticated.projects.feedback.copyMarkdown.mutationOptions(),
  );

  const copyMutation = useMutation({
    mutationFn: async () => {
      const markdown = readMarkdown.mutateAsync({ projectId, feedbackIds });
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
      className="h-7 text-xs"
      disabled={copyMutation.isPending}
      onClick={() => copyMutation.mutate()}
    >
      <Copy className="size-3.5" />
      Copy markdown
    </Button>
  );
}
