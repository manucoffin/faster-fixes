"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import type { SelectionFrame } from "../../_helpers/selection-frame";
import { RecordingStage } from "./recording-stage.client";
import { RemoveRecordingDialog } from "./remove-recording-dialog.client";
import { useDeleteFeedbackRecording } from "./use-delete-feedback-recording";

type RecordingPlayerProps = {
  feedbackId: string;
  projectId: string;
  selectionFrame: SelectionFrame | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Full-window surface over the inbox, above the detail panel.
export function RecordingPlayer({
  feedbackId,
  projectId,
  selectionFrame,
  open,
  onOpenChange,
}: RecordingPlayerProps) {
  const deleteRecording = useDeleteFeedbackRecording({
    projectId,
    onDeleted: () => onOpenChange(false),
  });
  const trpc = useTRPC();
  // Shared with the stage, so no second request; none while closed.
  const { data: playback } = useQuery({
    ...trpc.authenticated.projects.feedback.getRecordingPlayback.queryOptions({
      feedbackId,
    }),
    enabled: open,
  });
  const isNarrated = playback?.form === "narrated";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-screen w-screen max-w-none flex-col gap-0 rounded-none border-none p-0 sm:max-w-none">
        <div className="flex shrink-0 items-center gap-3 border-b px-4 py-3 pr-12">
          <DialogTitle className="text-sm">
            {isNarrated ? "Narrated recording" : "Recording"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {isNarrated
              ? "Recording the reviewer made of the page while describing it"
              : "Recording of the page before this feedback was submitted"}
          </DialogDescription>
          <div className="ml-auto">
            <RemoveRecordingDialog
              isNarrated={isNarrated}
              onConfirm={() => deleteRecording.mutate({ feedbackId })}
              disabled={deleteRecording.isPending}
            />
          </div>
        </div>
        <RecordingStage
          feedbackId={feedbackId}
          selectionFrame={selectionFrame}
        />
      </DialogContent>
    </Dialog>
  );
}
