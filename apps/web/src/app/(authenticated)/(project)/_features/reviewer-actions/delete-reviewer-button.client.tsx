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
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

type DeleteReviewerButtonProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  /** Unknown where the Reviewer is reached from one of their Feedback. */
  feedbackCount?: number;
  onDeleted?: () => void;
};

export function DeleteReviewerButton({
  projectId,
  reviewerId,
  reviewerName,
  feedbackCount,
  onDeleted,
}: DeleteReviewerButtonProps) {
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
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
        >
          <Trash2 className="size-4" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete reviewer</AlertDialogTitle>
          <AlertDialogDescription>
            Deleting <span className="font-medium">{reviewerName}</span> also
            deletes{" "}
            {feedbackCount === undefined
              ? "all their"
              : `their ${feedbackCount}`}{" "}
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
    </AlertDialog>
  );
}
