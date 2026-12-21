"use client";

import { SelectionMarker } from "@/app/_domains/video/_components/selection-marker";
import { formatFeedbackTime } from "@/app/_domains/video/_helpers/format-timecode";
import { mapSelectionToBox } from "@/app/_domains/video/_helpers/map-selection-to-box";
import { readVideoSelection } from "@/app/_domains/video/_helpers/read-video-selection";
import { ImageOff } from "lucide-react";
import { FeedbackTitleText } from "../../_components/feedback-title-text";
import {
  getElementContext,
  type getFeedbackDetailSections,
} from "../../_helpers/feedback-detail";
import { getSelectionFrame } from "../../_helpers/selection-frame";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { ElementContextCard } from "./element-context-card.client";
import { FeedbackAttachments } from "./feedback-attachments.client";
import { RecordingPlayer } from "./recording-player.client";
import { RecordingRow } from "./recording-row.client";
import { RecordingTranscript } from "./recording-transcript.client";
import { ScreenshotDialog } from "./screenshot-dialog.client";
import { SelectionFrameOverlay } from "./selection-frame-overlay";

type FeedbackItem = GetFeedbackDetailOutput;

// The captured frame is shown at its own aspect ratio, so the image box is the
// frame and the normalized Selection maps onto it as is.
const UNIT_BOX = { width: 1, height: 1 };

// Null when the Feedback marks nothing, so the switch is not offered.
function renderScreenshotOverlay(feedback: FeedbackItem) {
  if (feedback.videoId === null) {
    const frame = getSelectionFrame(feedback.metadata);
    return frame ? <SelectionFrameOverlay frame={frame} /> : null;
  }

  const geometry = mapSelectionToBox(
    readVideoSelection(feedback),
    UNIT_BOX,
    UNIT_BOX,
  );
  return geometry ? (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <SelectionMarker geometry={geometry} />
    </div>
  ) : null;
}

type FeedbackContentColumnProps = {
  feedback: FeedbackItem;
  sections: ReturnType<typeof getFeedbackDetailSections>;
  projectId: string;
  isPlayerOpen: boolean;
  onPlayerOpenChange: (open: boolean) => void;
};

export function FeedbackContentColumn({
  feedback,
  sections,
  projectId,
  isPlayerOpen,
  onPlayerOpenChange,
}: FeedbackContentColumnProps) {
  const element = getElementContext(feedback);
  const overlay = renderScreenshotOverlay(feedback);

  return (
    <>
      <FeedbackTitleText
        className="text-lg leading-snug font-semibold whitespace-pre-wrap"
        text={feedback.description}
        source={feedback.titleSource}
      />

      <FeedbackAttachments feedbackId={feedback.id} />

      {feedback.screenshotUrl ? (
        <ScreenshotDialog
          src={feedback.screenshotUrl}
          overlay={overlay}
          badge={
            feedback.videoId !== null && feedback.startMs !== null ? (
              <span className="absolute top-2 left-2 rounded border bg-background/90 px-1.5 py-0.5 font-mono text-xs text-foreground tabular-nums">
                {formatFeedbackTime(feedback.startMs, feedback.endMs)}
              </span>
            ) : undefined
          }
        />
      ) : (
        <div className="flex items-center justify-center gap-2 rounded-md border border-dashed py-6 text-xs text-muted-foreground">
          <ImageOff className="size-4 opacity-50" />
          No screenshot captured
        </div>
      )}

      {feedback.recording && (
        <>
          <RecordingRow
            feedbackId={feedback.id}
            durationMs={feedback.recording.durationMs}
            form={feedback.recording.form}
            onPlay={() => onPlayerOpenChange(true)}
          />
          {feedback.recording.form === "narrated" && (
            <RecordingTranscript key={feedback.id} feedbackId={feedback.id} />
          )}
          <RecordingPlayer
            feedbackId={feedback.id}
            projectId={projectId}
            selectionFrame={getSelectionFrame(feedback.metadata)}
            open={isPlayerOpen}
            onOpenChange={onPlayerOpenChange}
          />
        </>
      )}

      {feedback.narratedRecordingRemoved && (
        <p className="rounded-md border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
          Narrated recording removed.
        </p>
      )}

      {sections.elementContext && element.hasContext && (
        <ElementContextCard element={element} />
      )}
    </>
  );
}
