"use client";

import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { formatTimecode } from "@/app/_domains/video/_helpers/format-timecode";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import { FileWarning, Pause, Play } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { recordingTimelineMarks } from "../../_helpers/recording-log";
import {
  isInPageLoadGap,
  nextSilenceSkip,
  recordingCaptionAt,
  recordingPageLoadNotches,
  recordingSpeechBand,
} from "../../_helpers/recording-narration";
import { recordingSpeeds } from "../../_helpers/recording-stage";
import { VOICE_NOTICE_TEXT } from "../../_helpers/recording-voice";
import type { SelectionFrame } from "../../_helpers/selection-frame";
import { LabelledSwitch } from "./labelled-switch.client";
import { RecordingLog } from "./recording-log.client";
import { RecordingTimeline } from "./recording-timeline.client";
import { SelectionFrameOverlay } from "./selection-frame-overlay";
import { SelectionFrameSwitch } from "./selection-frame-switch.client";
import { useRecordingStage } from "./use-recording-stage";
import { useStoredSwitch } from "./use-stored-switch";

const CAPTIONS_STORAGE_KEY = "faster-fixes:recording-captions";
const SKIP_SILENCE_STORAGE_KEY = "faster-fixes:recording-skip-silence";

type RecordingStageProps = {
  feedbackId: string;
  /** Null when the Feedback has no Selection geometry: no frame, no switch. */
  selectionFrame: SelectionFrame | null;
};

export function RecordingStage({
  feedbackId,
  selectionFrame: feedbackSelectionFrame,
}: RecordingStageProps) {
  const {
    frameRef,
    events,
    form,
    status,
    areControlsEnabled,
    isResourceNoticeShown,
    state,
    time,
    duration,
    isOnSelectionInstant,
    speed,
    audioRef,
    audioSrc,
    onAudioError,
    voiceNotice,
    togglePlayback,
    seek,
    setSpeed,
  } = useRecordingStage(feedbackId);
  // A narrated Recording has no Selection to frame.
  const selectionFrame = form === "narrated" ? null : feedbackSelectionFrame;
  const isPlaying = state === "playing";
  const isLoaded = status === "loaded";
  const [isFrameShown, setIsFrameShown] = useState(true);
  const trpc = useTRPC();
  // Shared with the stage hook and the log, so no second request.
  const { data: playback } = useQuery(
    trpc.authenticated.projects.feedback.getRecordingPlayback.queryOptions({
      feedbackId,
    }),
  );
  const [areCaptionsOn, setAreCaptionsOn] = useStoredSwitch(
    CAPTIONS_STORAGE_KEY,
    true,
  );
  const clock =
    isLoaded && playback && playback.startedAt !== null
      ? { startedAt: playback.startedAt, durationMs: playback.durationMs }
      : null;
  const marks = clock
    ? recordingTimelineMarks(playback?.entries ?? [], clock)
    : [];
  const narratedEntries =
    clock && form === "narrated" ? (playback?.entries ?? []) : [];
  // Captions and the band read the sentences, so only a ready transcript.
  const hasSentences =
    narratedEntries.length > 0 && playback?.transcript?.state === "ready";
  const speechBand =
    clock && hasSentences ? recordingSpeechBand(narratedEntries, clock) : [];
  const caption =
    clock && hasSentences && areCaptionsOn
      ? recordingCaptionAt(narratedEntries, clock, time)
      : null;
  const notches = clock ? recordingPageLoadNotches(narratedEntries, clock) : [];
  const isPageLoadShown = isInPageLoadGap(notches, time);
  const [isSkipSilenceOn, setIsSkipSilenceOn] = useStoredSwitch(
    SKIP_SILENCE_STORAGE_KEY,
    false,
  );
  // Without sentences, speech cannot be told from silence.
  const isSkipSilenceOffered =
    clock !== null &&
    form === "narrated" &&
    playback?.transcript?.state === "ready";
  const skipTo =
    clock && isSkipSilenceOffered && isSkipSilenceOn && isPlaying
      ? nextSilenceSkip({
          entries: narratedEntries,
          clock,
          transcriptState: playback.transcript?.state ?? null,
          time,
        })
      : null;
  // The ordinary seek, so the voice jumps with the replay.
  const skipSilence = useEffectEvent((to: number) => seek(to));
  useEffect(() => {
    if (skipTo !== null) skipSilence(skipTo);
  }, [skipTo]);

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 bg-muted/30">
          {status === "unplayable" ? (
            <Empty className="h-full">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileWarning />
                </EmptyMedia>
                <EmptyDescription>
                  This recording cannot be played. See the screenshot for the
                  reported state.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {events && (
                <iframe
                  ref={frameRef}
                  src="/recording-player"
                  title={
                    form === "narrated" ? "Narrated recording" : "Recording"
                  }
                  // The minimum the replayer needs; it sandboxes the rebuilt page itself.
                  sandbox="allow-scripts allow-same-origin"
                  referrerPolicy="no-referrer"
                  className={cn(
                    "absolute inset-0 size-full border-0",
                    status === "loading" && "invisible",
                  )}
                />
              )}
              {status === "loading" && (
                <Skeleton className="absolute inset-6 rounded-md" />
              )}
              {/* Over the frame, so a click on the page plays and pauses and
                keeps focus, and so Space, in the dashboard. */}
              {isLoaded && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="absolute inset-0 cursor-default"
                  onClick={togglePlayback}
                />
              )}
              {isPageLoadShown && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="rounded-md bg-background/90 px-3 py-1.5 text-sm font-medium shadow-sm">
                    Page load
                  </span>
                </div>
              )}
              {caption && (
                <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-6">
                  <p className="max-w-2xl rounded-md bg-foreground/80 px-3 py-1.5 text-center text-sm leading-snug text-background">
                    {caption}
                  </p>
                </div>
              )}
              {selectionFrame && isFrameShown && isOnSelectionInstant && (
                <SelectionFrameBox frame={selectionFrame} />
              )}
            </>
          )}
        </div>
        {audioSrc && (
          // Played by the stage only: no native controls, nothing to show.
          <audio
            ref={audioRef}
            src={audioSrc}
            preload="auto"
            onError={onAudioError}
          />
        )}
        {voiceNotice && (
          <p className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">
            {VOICE_NOTICE_TEXT[voiceNotice]}
          </p>
        )}
        {isResourceNoticeShown && (
          <p className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">
            This page may look different from what the reviewer saw. The
            screenshot is exact.
          </p>
        )}
        <div className="flex shrink-0 items-center gap-3 border-t px-4 py-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={isPlaying ? "Pause" : "Play"}
            aria-keyshortcuts="Space"
            title={isPlaying ? "Pause (Space)" : "Play (Space)"}
            disabled={!areControlsEnabled}
            onClick={togglePlayback}
          >
            {isPlaying ? <Pause /> : <Play />}
          </Button>
          <span className="shrink-0 font-mono text-sm tabular-nums">
            {formatTimecode(time)}
            <span className="text-muted-foreground">
              {" "}
              / {formatTimecode(duration)}
            </span>
          </span>
          <RecordingTimeline
            time={time}
            duration={duration}
            disabled={!areControlsEnabled}
            marks={marks}
            speechBand={speechBand}
            notches={notches}
            onSeek={seek}
          />
          <div
            role="group"
            aria-label="Playback speed"
            className="flex shrink-0 items-center"
          >
            {recordingSpeeds(form).map((rate) => (
              <Button
                key={rate}
                variant="ghost"
                size="sm"
                aria-pressed={speed === rate}
                disabled={!areControlsEnabled}
                className={cn(
                  "font-mono tabular-nums",
                  speed !== rate && "text-muted-foreground",
                )}
                onClick={() => setSpeed(rate)}
              >
                {rate}x
              </Button>
            ))}
          </div>
          {hasSentences && (
            <LabelledSwitch
              label="Captions"
              checked={areCaptionsOn}
              onCheckedChange={setAreCaptionsOn}
              className="shrink-0"
            />
          )}
          {isSkipSilenceOffered && (
            <LabelledSwitch
              label="Skip silence"
              checked={isSkipSilenceOn}
              onCheckedChange={setIsSkipSilenceOn}
              className="shrink-0"
            />
          )}
          {selectionFrame && (
            <SelectionFrameSwitch
              checked={isFrameShown}
              onCheckedChange={setIsFrameShown}
              className="shrink-0"
            />
          )}
        </div>
      </div>
      <RecordingLog
        feedbackId={feedbackId}
        time={time}
        isLoaded={isLoaded}
        onSeek={seek}
      />
    </div>
  );
}

type SelectionFrameBoxProps = {
  frame: SelectionFrame;
};

// Fits the Selection's viewport to the stage as the player document fits the
// recorded one, so the frame's percentages land on the replayed page.
function SelectionFrameBox({ frame }: SelectionFrameBoxProps) {
  const ratio = frame.aspectRatio;

  return (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
      style={{ containerType: "size" }}
    >
      <div
        className="relative shrink-0"
        style={{
          width: `min(100cqw, ${String(ratio * 100)}cqh)`,
          height: `min(100cqh, ${String(100 / ratio)}cqw)`,
        }}
      >
        <SelectionFrameOverlay frame={frame} />
      </div>
    </div>
  );
}
