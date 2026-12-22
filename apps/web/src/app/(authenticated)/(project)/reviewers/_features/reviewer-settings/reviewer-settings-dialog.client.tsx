"use client";

import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Settings2 } from "lucide-react";

import { ReviewerSettingsSection } from "./reviewer-settings-section.client";

type ReviewerSettingsDialogProps = {
  projectId: string;
};

export function ReviewerSettingsDialog({
  projectId,
}: ReviewerSettingsDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings2 className="size-4" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reviewer settings</DialogTitle>
          <DialogDescription>
            Choose what the Reviewers of this project see and which emails they
            receive.
          </DialogDescription>
        </DialogHeader>
        <ReviewerSettingsSection projectId={projectId} />
      </DialogContent>
    </Dialog>
  );
}
