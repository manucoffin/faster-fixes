"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { writeToClipboard } from "../../_helpers/write-to-clipboard";

type CopyFeedbackLinkProps = {
  feedbackId: string;
};

export function CopyFeedbackLink({ feedbackId }: CopyFeedbackLinkProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const copyMutation = useMutation({
    mutationFn: async () => {
      // Always the current link: "New link" may have replaced it.
      const url = queryClient
        .fetchQuery({
          ...trpc.authenticated.projects.feedback.getFeedbackLink.queryOptions({
            feedbackId,
          }),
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
        throw new Error("Could not copy the Feedback link to the clipboard.");
      }
    },
    onSuccess: () => toast.success("Feedback link copied."),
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
      Copy Feedback link
    </Button>
  );
}
