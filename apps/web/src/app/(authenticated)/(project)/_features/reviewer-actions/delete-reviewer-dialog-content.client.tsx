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

type DeleteReviewerDialogContentProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  /** Unknown where the Reviewer is reached from one of their Feedback. */
  feedbackCount?: number;
  onDeleted?: () => void;
  /** For a dialog with no trigger of its own to give the focus back to. */
  onCloseAutoFocus?: () => void;
};

/** Goes inside an `AlertDialog`, opened by a button or from a menu. */
export function DeleteReviewerDialogContent({
  projectId,
  reviewerId,
  reviewerName,
  feedbackCount,
  onDeleted,
  onCloseAutoFocus,
}: DeleteReviewerDialogContentProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const deleteReviewer = useMutation(
    trpc.authenticated.projects.reviewer.delete.mutationOptions({
      onSuccess: async () => {
        onDeleted?.();
        // Their Feedback goes with them, so every read of the board is stale.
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
            queryKey:
              trpc.authenticated.projects.feedback.countToHandle.queryKey({
                projectId,
              }),
          }),
          queryClient.invalidateQueries({
            queryKey:
              trpc.authenticated.projects.feedback.listArchived.queryKey({
                projectId,
              }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.video.get.pathKey(),
          }),
        ]);
        toast.success("Reviewer deleted.");
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );

  return (
    <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete reviewer</AlertDialogTitle>
        <AlertDialogDescription>
          Deleting <span className="font-medium">{reviewerName}</span> also
          deletes{" "}
          {feedbackCount === undefined ? "all their" : `their ${feedbackCount}`}{" "}
          feedback, with its comments and files. This cannot be undone.
          Deactivating keeps the feedback.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction
          onClick={() => deleteReviewer.mutate({ reviewerId })}
          variant="destructive"
        >
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
