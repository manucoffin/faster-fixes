"use client";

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

type OpenOriginsDialogProps = {
  /** The entries to confirm, or `null` while nothing waits. */
  newOpenOrigins: string[] | null;
  sharedReview: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function OpenOriginsDialog({
  newOpenOrigins,
  sharedReview,
  onClose,
  onConfirm,
}: OpenOriginsDialogProps) {
  return (
    <AlertDialog
      open={newOpenOrigins !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {newOpenOrigins?.length === 1
              ? "Open this origin?"
              : "Open these origins?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {sharedReview
              ? "Anyone visiting this origin can leave feedback and read the feedback of others."
              : "Anyone visiting this origin can leave feedback."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="flex flex-col gap-1">
          {newOpenOrigins?.map((origin) => (
            <li key={origin} className="font-mono text-sm break-all">
              {origin}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            Open and update
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
