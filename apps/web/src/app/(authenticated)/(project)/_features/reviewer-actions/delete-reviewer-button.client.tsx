"use client";

import {
  AlertDialog,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { Trash2 } from "lucide-react";
import { DeleteReviewerDialogContent } from "./delete-reviewer-dialog-content.client";

type DeleteReviewerButtonProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  onDeleted: () => void;
};

export function DeleteReviewerButton({
  projectId,
  reviewerId,
  reviewerName,
  onDeleted,
}: DeleteReviewerButtonProps) {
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
      <DeleteReviewerDialogContent
        projectId={projectId}
        reviewerId={reviewerId}
        reviewerName={reviewerName}
        onDeleted={onDeleted}
      />
    </AlertDialog>
  );
}
