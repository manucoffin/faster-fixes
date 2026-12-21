"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { toast } from "sonner";

type DeactivateReviewerDialogContentProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  /** For a dialog with no trigger of its own to give the focus back to. */
  onCloseAutoFocus?: () => void;
};

/** Goes inside an `AlertDialog`, opened by a button or from a menu. */
export function DeactivateReviewerDialogContent({
  projectId,
  reviewerId,
  reviewerName,
  onCloseAutoFocus,
}: DeactivateReviewerDialogContentProps) {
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
            queryKey: trpc.authenticated.projects.feedback.getDetail.queryKey({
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
    <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>Deactivate reviewer</AlertDialogTitle>
        <AlertDialogDescription>
          <span className="font-medium">{reviewerName}</span> will no longer be
          able to submit feedback. Their feedback is kept, and restoring them
          makes their link work again.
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
  );
}
