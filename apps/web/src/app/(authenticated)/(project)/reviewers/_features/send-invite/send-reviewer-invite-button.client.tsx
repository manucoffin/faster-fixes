"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Mail } from "lucide-react";
import { toast } from "sonner";

type SendReviewerInviteButtonProps = {
  projectId: string;
  reviewerId: string;
  email: string;
  invited: boolean;
};

export function SendReviewerInviteButton({
  projectId,
  reviewerId,
  email,
  invited,
}: SendReviewerInviteButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const sendInvite = useMutation(
    trpc.authenticated.projects.reviewer.sendInvite.mutationOptions({
      onSuccess: async (result) => {
        if (!result.sent) {
          // The Email ceiling never refuses the action: nothing left, and the
          // Member needs to know why.
          toast.warning(
            result.resetsAt
              ? `The invite was not sent. Your organization reached its email limit, which resets on ${formatDay(result.resetsAt)}.`
              : "The invite was not sent. Your organization reached its email limit.",
          );
          return;
        }
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        toast.success(`Invite sent to ${email}.`);
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={sendInvite.isPending}
      onClick={() => sendInvite.mutate({ reviewerId })}
    >
      <Mail className="size-4" />
      {invited ? "Resend invite" : "Send invite"}
    </Button>
  );
}

function formatDay(date: Date) {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
