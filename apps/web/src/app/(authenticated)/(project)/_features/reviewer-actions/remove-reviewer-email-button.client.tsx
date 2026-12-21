"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { MailX } from "lucide-react";
import { toast } from "sonner";

type RemoveReviewerEmailButtonProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  email: string;
};

/**
 * Removes the address a Reviewer of a Video set themself. A Member cannot
 * type one for them, so removing is the only edit, for an erasure request.
 */
export function RemoveReviewerEmailButton({
  projectId,
  reviewerId,
  reviewerName,
  email,
}: RemoveReviewerEmailButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const removeEmail = useMutation(
    trpc.authenticated.projects.reviewer.update.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.list.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.getDetail.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.video.get.pathKey(),
          }),
          // The line under the composer says whether a Reply is emailed.
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.getConversation.pathKey(),
          }),
        ]);
        toast.success("Email address removed.");
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
        >
          <MailX className="size-4" />
          Remove email
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove email address</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium">{email}</span> is erased from{" "}
            <span className="font-medium">{reviewerName}</span>, and no more
            emails are sent to them. Only they can set an address again, from
            the Share link page.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => removeEmail.mutate({ reviewerId, email: null })}
            variant="destructive"
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
