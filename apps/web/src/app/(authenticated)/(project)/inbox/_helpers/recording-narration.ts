import type { RecordingTimelineEntry } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import {
  type RecordingLogClock,
  recordingLogStepText,
  recordingLogTime,
} from "./recording-log";

// What the stage draws over the replay and along the timeline of a narrated
// Recording: the caption, the speech band, the page-load notches and the
// "Page load" state. Sentences are in the entries only when the transcript is
// ready, so none of these show without one.

/**
 * The sentence being said at an instant of the player's clock: the one whose
 * start and end contain it. `null` between sentences and with none.
 */
export function recordingCaptionAt(
  entries: readonly RecordingTimelineEntry[],
  clock: RecordingLogClock,
  time: number,
): string | null {
  const instant = clock.startedAt + time;
  for (const entry of entries) {
    if (entry.kind !== "voice") continue;
    const { startedAt, endedAt, text } = entry.sentence;
    if (instant >= startedAt && instant < endedAt && text.trim() !== "") {
      return text.trim();
    }
  }
  return null;
}

/** A stretch of the timeline, along the duration, from 0 to 1. */
export type RecordingTimelineSpan = { start: number; end: number };

/**
 * One segment per sentence, from its start to its end, clamped to the
 * Recording's bounds. A sentence wholly outside them is left out.
 */
export function recordingSpeechBand(
  entries: readonly RecordingTimelineEntry[],
  { startedAt, durationMs }: RecordingLogClock,
): RecordingTimelineSpan[] {
  if (durationMs <= 0) return [];
  return entries.flatMap((entry) => {
    if (entry.kind !== "voice") return [];
    const start = clamp(entry.sentence.startedAt - startedAt, durationMs);
    const end = clamp(entry.sentence.endedAt - startedAt, durationMs);
    if (end <= start) return [];
    return [{ start: start / durationMs, end: end / durationMs }];
  });
}

export type RecordingPageLoadNotch = RecordingTimelineSpan & {
  /** On the player's clock: where the gap starts and where the load is. */
  startTime: number;
  time: number;
  text: string;
};

/**
 * A notch per page load after the first, spanning the time it left
 * unrecorded and ending on the load, which a click seeks to. The first load
 * has no gap and no notch.
 */
export function recordingPageLoadNotches(
  entries: readonly RecordingTimelineEntry[],
  clock: RecordingLogClock,
): RecordingPageLoadNotch[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== "step" || entry.step.type !== "load") return [];
    const { gapMs } = entry.step;
    if (gapMs === undefined) return [];
    const time = recordingLogTime(entry, clock);
    const startTime = Math.max(0, time - gapMs);
    const position = (at: number) =>
      clock.durationMs > 0 ? at / clock.durationMs : 0;
    return [
      {
        startTime,
        time,
        start: position(startTime),
        end: position(time),
        text: recordingLogStepText(entry.step),
      },
    ];
  });
}

/** Whether the playhead is inside a page load's gap, where nothing moves. */
export function isInPageLoadGap(
  notches: readonly RecordingPageLoadNotch[],
  time: number,
): boolean {
  return notches.some(
    ({ startTime, time: loadTime }) => time >= startTime && time < loadTime,
  );
}

function clamp(time: number, durationMs: number): number {
  return Math.min(durationMs, Math.max(0, time));
}
