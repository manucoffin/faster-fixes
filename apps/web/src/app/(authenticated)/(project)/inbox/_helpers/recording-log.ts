import { collapseWhitespace } from "@/app/_domains/feedback/_helpers/format-diagnostic-entry";
import { formatTimelineStep } from "@/app/_domains/feedback/_helpers/format-timeline-lines";
import type { TranscriptState } from "@/app/_domains/feedback/_helpers/get-transcript-sentences";
import type { RecordingTimelineEntry } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import type { RecordingStep } from "@/app/_domains/feedback/_helpers/read-recording-steps";

// The log beside the player: the merged timeline entries, placed on the
// player's clock, which counts milliseconds from the start of the Recording.

const RECORDING_LOG_SOURCES = ["voice", "step", "console", "network"] as const;

export type RecordingLogSource = (typeof RECORDING_LOG_SOURCES)[number];

/**
 * The sources of the log, in their order. "Voice" comes first and exists only
 * for a Recording with a transcript, in any state: never for the automatic
 * form, nor for a narrated one on an instance that did not transcribe it.
 */
export function recordingLogSources(
  transcript: { state: TranscriptState } | null,
): RecordingLogSource[] {
  return RECORDING_LOG_SOURCES.filter(
    (source) => source !== "voice" || transcript !== null,
  );
}

/**
 * The one line the "Voice" source shows in place of sentences, `null` when the
 * transcript is ready and its sentences are the lines.
 */
export function recordingLogVoiceStateLine(
  state: TranscriptState,
): string | null {
  if (state === "pending") return "Transcription in progress.";
  if (state === "empty") return "No speech detected.";
  if (state === "unavailable") return "The transcript is unavailable.";
  return null;
}

/** The entries of the sources that are on, in their order. */
export function filterRecordingLog(
  entries: readonly RecordingTimelineEntry[],
  hidden: ReadonlySet<RecordingLogSource>,
): RecordingTimelineEntry[] {
  return entries.filter((entry) => !hidden.has(entry.kind));
}

/**
 * The index of the last entry at or before the playhead, `-1` when the
 * playhead is before the first entry or there is no clock to place it on.
 */
export function findCurrentLogEntry(
  entries: readonly RecordingTimelineEntry[],
  clock: RecordingLogClock | null,
  time: number,
): number {
  if (!clock) return -1;
  const at = clock.startedAt + time;
  let current = -1;
  // The entries are in time order.
  for (const [index, entry] of entries.entries()) {
    if (entry.timestamp > at) break;
    current = index;
  }
  return current;
}

export type RecordingLogClock = {
  /** Epoch milliseconds of the Recording's first event. */
  startedAt: number;
  durationMs: number;
};

/**
 * Where an entry sits on the player's clock. An entry logged before the
 * Recording started sits at its start.
 */
export function recordingLogTime(
  entry: RecordingTimelineEntry,
  { startedAt, durationMs }: RecordingLogClock,
): number {
  return Math.min(durationMs, Math.max(0, entry.timestamp - startedAt));
}

export type RecordingTimelineMarkTone = "step" | "warning" | "error";

export type RecordingTimelineMark = {
  /** On the player's clock. */
  time: number;
  /** Along the duration, from 0 to 1. */
  position: number;
  tone: RecordingTimelineMarkTone;
  text: string;
};

/**
 * The marks on the player's timeline: a dot per step, a tick per console
 * error, console warning and failed request. Other entries, sentences
 * included, are in the log only, and a load with a gap is drawn as a notch
 * over its gap instead of a dot. Filters of the log do not apply.
 */
export function recordingTimelineMarks(
  entries: readonly RecordingTimelineEntry[],
  clock: RecordingLogClock,
): RecordingTimelineMark[] {
  return entries.flatMap((entry) => {
    const tone = markTone(entry);
    if (!tone) return [];
    const time = recordingLogTime(entry, clock);
    return [
      {
        time,
        position: clock.durationMs > 0 ? time / clock.durationMs : 0,
        tone,
        text: recordingLogEntryText(entry),
      },
    ];
  });
}

function markTone(
  entry: RecordingTimelineEntry,
): RecordingTimelineMarkTone | null {
  if (entry.kind === "step") {
    return entry.step.gapMs === undefined ? "step" : null;
  }
  return diagnosticMarkTone(entry);
}

/**
 * The tone of a Diagnostic Trail entry the timeline marks: a console error,
 * a console warning or a failed request. `null` for any other entry.
 */
export function diagnosticMarkTone(
  entry: RecordingTimelineEntry,
): Exclude<RecordingTimelineMarkTone, "step"> | null {
  if (entry.kind === "console") {
    if (entry.entry.level === "error") return "error";
    return entry.entry.level === "warn" ? "warning" : null;
  }
  if (entry.kind !== "network") return null;
  const { status } = entry.entry;
  return status === 0 || status >= 400 ? "error" : null;
}

/**
 * A step as the log words it. A narrated Recording's load after the first
 * also says how long was not recorded, such as "Page loaded. 1.6 s not
 * recorded.".
 */
export function recordingLogStepText(step: RecordingStep): string {
  const text = formatTimelineStep(step);
  if (step.type !== "load" || step.gapMs === undefined) return text;
  const seconds = (Math.round(step.gapMs / 100) / 10).toFixed(1);
  return `${text}. ${seconds} s not recorded.`;
}

/** An entry as one line of plain text. */
function recordingLogEntryText(entry: RecordingTimelineEntry): string {
  if (entry.kind === "step") return recordingLogStepText(entry.step);
  if (entry.kind === "voice") return entry.sentence.text;
  if (entry.kind === "console") {
    return `${entry.entry.level} ${collapseWhitespace(entry.entry.message)}`;
  }
  const { method, url, status } = entry.entry;
  return `${method} ${url} ${status === 0 ? "err" : String(status)}`;
}
