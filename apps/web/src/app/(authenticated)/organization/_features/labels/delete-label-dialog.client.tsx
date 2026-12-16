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
import { toast } from "sonner";

type DeleteLabelDialogProps = {
  label: { id: string; name: string; feedbackCount: number };
};

function describeDeletion(feedbackCount: number) {
  if (feedbackCount === 0) {
    return "No feedback carries this label. Deleting it is final.";
  }
  const carried =
    feedbackCount === 1
      ? "1 feedback carries this label"
      : `${feedbackCount} feedback carry this label`;
  return `${carried}. Deleting it removes it from all of them, and is final.`;
}

export function DeleteLabelDialog({ label }: DeleteLabelDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const deleteLabel = useMutation(
    trpc.authenticated.organization.label.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(
          trpc.authenticated.organization.label.list.queryFilter(),
        );
        toast.success("Label deleted.");
      },
      onError: (error) => {
        toast.error(error.message || "The label could not be deleted.");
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
          disabled={deleteLabel.isPending}
        >
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete the label {label.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {describeDeletion(label.feedbackCount)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => deleteLabel.mutate({ labelId: label.id })}
          >
            Delete label
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
