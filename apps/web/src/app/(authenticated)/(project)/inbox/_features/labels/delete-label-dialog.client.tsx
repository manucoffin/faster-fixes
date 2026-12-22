"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { toast } from "sonner";
import { useInvalidateLabels } from "./use-invalidate-labels";

type DeleteLabelDialogProps = {
  label: { id: string; name: string; feedbackCount: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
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

export function DeleteLabelDialog({
  label,
  open,
  onOpenChange,
}: DeleteLabelDialogProps) {
  const trpc = useTRPC();
  const invalidateLabels = useInvalidateLabels();

  const deleteLabel = useMutation(
    trpc.authenticated.organization.label.delete.mutationOptions({
      onSuccess: async () => {
        await invalidateLabels();
        toast.success("Label deleted.");
      },
      onError: (error) => {
        toast.error(error.message || "The label could not be deleted.");
      },
    }),
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
