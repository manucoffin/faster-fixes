"use client";

import { SelectionMarker } from "@/app/_domains/video/_components/selection-marker";
import { formatFeedbackTime } from "@/app/_domains/video/_helpers/format-timecode";
import { mapSelectionToBox } from "@/app/_domains/video/_helpers/map-selection-to-box";
import { readVideoSelection } from "@/app/_domains/video/_helpers/read-video-selection";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { cn } from "@workspace/ui/lib/utils";
import { ImageOff } from "lucide-react";
import { parseAsBoolean, useQueryState } from "nuqs";
import {
  getElementContext,
  getFeedbackDetailSections,
} from "../../_helpers/feedback-detail";
import { getSelectionFrame } from "../../_helpers/selection-frame";
import type { ListFeedbackOutput } from "../../_services/list-feedback";
import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import { ElementContextCard } from "./element-context-card.client";
import { FeedbackPanelPrototype } from "../feedback-panel-prototype/feedback-panel-prototype.client";
import { FeedbackPropertiesRail } from "./feedback-properties-rail.client";
import { FeedbackTitleText } from "../../_components/feedback-title-text";
import { RecordingPlayer } from "./recording-player.client";
import { RecordingRow } from "./recording-row.client";
import { RecordingTranscript } from "./recording-transcript.client";
import { ScreenshotDialog } from "./screenshot-dialog.client";
import { SelectionFrameOverlay } from "./selection-frame-overlay";

type FeedbackItem = ListFeedbackOutput[number];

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

type FeedbackDetailPanelProps = {
  feedback: FeedbackItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  hasGitHubLink?: boolean;
  hasLinearLink?: boolean;
  hasJiraLink?: boolean;
  hasTrelloLink?: boolean;
};

export function FeedbackDetailPanel({
  feedback,
  open,
  onOpenChange,
  projectId,
  hasGitHubLink = false,
  hasLinearLink = false,
  hasJiraLink = false,
  hasTrelloLink = false,
}: FeedbackDetailPanelProps) {
  // Beside `feedbackId` in the address, so a link can land on the player.
  const [isPlayerOpen, setIsPlayerOpen] = useQueryState(
    "player",
    parseAsBoolean.withDefault(false),
  );

  if (!feedback) return null;

  // PROTOTYPE, throwaway: outside production the panel is the conversation and
  // triage prototype, switchable with `?variant=A|B|C`.
  if (process.env.NODE_ENV !== "production") {
    return (
      <FeedbackPanelPrototype
        feedback={feedback}
        open={open}
        onOpenChange={onOpenChange}
      />
    );
  }

  const element = getElementContext(feedback);
  const sections = getFeedbackDetailSections(feedback);
  const overlay = renderScreenshotOverlay(feedback);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) void setIsPlayerOpen(null);
        onOpenChange(next);
      }}
    >
      <SheetContent className="gap-0 overflow-y-auto sm:max-w-3xl">
        <SheetTitle className="sr-only">Feedback detail</SheetTitle>
        <SheetDescription className="sr-only">
          View and manage feedback details
        </SheetDescription>

        <div
          className={cn(
            "h-1 w-full shrink-0",
            getFeedbackStatusAppearance(feedback.status).swatchClassName,
          )}
        />

        <div className="grid min-h-full md:grid-cols-[1fr_15rem]">
          <div className="flex min-w-0 flex-col gap-5 p-5 pr-12 md:pr-5">
            <FeedbackTitleText
              className="text-lg leading-snug font-semibold whitespace-pre-wrap"
              text={feedback.comment}
              source={feedback.titleSource}
            />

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
                  onPlay={() => void setIsPlayerOpen(true)}
                />
                {feedback.recording.form === "narrated" && (
                  <RecordingTranscript
                    key={feedback.id}
                    feedbackId={feedback.id}
                  />
                )}
                <RecordingPlayer
                  feedbackId={feedback.id}
                  projectId={projectId}
                  selectionFrame={getSelectionFrame(feedback.metadata)}
                  open={isPlayerOpen}
                  onOpenChange={(next) => void setIsPlayerOpen(next || null)}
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
          </div>

          <FeedbackPropertiesRail
            feedback={feedback}
            sections={sections}
            projectId={projectId}
            hasGitHubLink={hasGitHubLink}
            hasLinearLink={hasLinearLink}
            hasJiraLink={hasJiraLink}
            hasTrelloLink={hasTrelloLink}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
