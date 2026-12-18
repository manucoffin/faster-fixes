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
import { UserX } from "lucide-react";
import { toast } from "sonner";

type DeactivateReviewerButtonProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
};

export function DeactivateReviewerButton({
  projectId,
  reviewerId,
  reviewerName,
}: DeactivateReviewerButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const deactivateReviewer = useMutation(
    trpc.authenticated.projects.reviewer.update.mutationOptions({
      onSuccess: async () => {
        // The Reviewers list and the Feedback panel both show the Status.
        await Promise.all([
          queryClient.invalidateQueries(
            trpc.authenticated.projects.reviewer.list.queryOptions({
              projectId,
            }),
          ),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.list.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.video.get.pathKey(),
          }),
        ]);
        toast.success("Reviewer deactivated.");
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
          <UserX className="size-4" />
          Deactivate
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate reviewer</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium">{reviewerName}</span> will no longer
            be able to submit feedback. Their feedback is kept, and restoring
            them makes their link work again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              deactivateReviewer.mutate({ reviewerId, active: false })
            }
            variant="destructive"
          >
            Deactivate
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
