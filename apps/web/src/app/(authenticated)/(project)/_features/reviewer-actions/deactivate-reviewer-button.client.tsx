"use client";

import {
  AlertDialog,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { UserX } from "lucide-react";
import { DeactivateReviewerDialogContent } from "./deactivate-reviewer-dialog-content.client";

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
      <DeactivateReviewerDialogContent
        projectId={projectId}
        reviewerId={reviewerId}
        reviewerName={reviewerName}
      />
    </AlertDialog>
  );
}
