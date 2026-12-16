import type { DiagnosticTrail } from "@fasterfixes/core";

import {
  formatConsoleEntry,
  formatNetworkEntry,
} from "./format-diagnostic-entry";
import type {
  RecordingTimeline,
  RecordingTimelineEntry,
} from "./merge-recording-timeline";
import {
  AREA_SELECTION_LABEL,
  type RecordingStep,
} from "./read-recording-steps";
import { quoteMarkdownInline } from "./quote-markdown";

export type TimelineLeftOut = {
  /** Where the whole log is, said after the number the cut left out. */
  fullLog: string;
  /** The Diagnostic Trail, which carries what the Widget left out. */
  diagnosticTrail: DiagnosticTrail | null | undefined;
};

/**
 * The clock of a narrated timeline, the player's: times count from the start
 * of the Recording. Without it, times count back from the Selection.
 */
export type TimelineClock = {
  /** Epoch milliseconds of the Recording's start. */
  startedAt: number;
};

/**
 * Render a merged timeline as markdown lines: what was left out first, then
 * one bullet per entry with its time, from the Selection or, given a
 * `clock`, from the start of the Recording. Returns `[]` for an empty
 * timeline, like `formatDiagnosticTrailLines`.
 */
export function formatTimelineLines(
  timeline: RecordingTimeline,
  leftOut: TimelineLeftOut,
  clock?: TimelineClock,
): string[] {
  if (timeline.entries.length === 0) return [];
  const notes = formatTimelineNotes(timeline, leftOut);

  return [
    ...notes,
    ...(notes.length > 0 ? [""] : []),
    ...timeline.entries.map(
      (entry) => `- ${formatTimelineTime(entry, clock)}  ${formatEntry(entry)}`,
    ),
  ];
}

/**
 * What the cut and the Selection left out, one line each. The cut's line says
 * where the whole log is and what the Widget left out at capture.
 */
export function formatTimelineNotes(
  { droppedCount, afterSelectionCount }: RecordingTimeline,
  leftOut: TimelineLeftOut,
): string[] {
  return [
    droppedCount > 0
      ? [
          `${droppedCount} ${entriesNoun(droppedCount)} left out.`,
          leftOut.fullLog,
          widgetLeftOutSentence(leftOut.diagnosticTrail),
        ]
          .filter((sentence) => sentence !== null)
          .join(" ")
      : null,
    afterSelectionCount > 0
      ? `${afterSelectionCount} ${entriesNoun(afterSelectionCount)} after the Selection omitted.`
      : null,
  ].filter((note) => note !== null);
}

/**
 * What the Widget left out of the Trail at capture, such as "The Widget left
 * out 30 console and 12 network entries.", or `null` when it left out none.
 * Read defensively: the Trail is stored as JSON.
 */
function widgetLeftOutSentence(
  diagnosticTrail: DiagnosticTrail | null | undefined,
): string | null {
  const leftOut: unknown = diagnosticTrail?.leftOut;
  if (typeof leftOut !== "object" || leftOut === null) return null;
  const { console: consoleCount, network: networkCount } = leftOut as Record<
    string,
    unknown
  >;
  const counts = [
    [readCount(consoleCount), "console"],
    [readCount(networkCount), "network"],
  ] as const;
  const parts = counts
    .filter(([count]) => count > 0)
    .map(([count, stream]) => `${count} ${stream}`);
  if (parts.length === 0) return null;
  const total = counts.reduce((sum, [count]) => sum + count, 0);
  return `The Widget left out ${parts.join(" and ")} ${entriesNoun(total)}.`;
}

function readCount(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 0;
}

function formatEntry(entry: RecordingTimelineEntry): string {
  if (entry.kind === "console") return formatConsoleEntry(entry.entry);
  if (entry.kind === "network") return formatNetworkEntry(entry.entry);
  if (entry.kind === "voice") {
    return formatTimelineSentence(entry.sentence.text);
  }
  return formatTimelineStep(entry.step);
}

/** A sentence said, as a timeline line, quoted since the Reviewer said it. */
function formatTimelineSentence(text: string): string {
  return `said ${quoteMarkdownInline(text)}`;
}

export function formatTimelineStep({
  type,
  label,
  selector,
  detail,
}: RecordingStep): string {
  // The label of the opening step is its wording; the detail is where from.
  if (type === "load") return detail ? `${label}, from ${detail}` : `${label}`;
  // An area has no element to name: its label is the wording.
  if (type === "selection" && label === AREA_SELECTION_LABEL && !selector) {
    return label;
  }
  const parts = [type, label, selector ? `(${selector})` : null, detail].filter(
    (part) => part !== null,
  );
  const line = parts.join(" ");
  return type === "selection"
    ? `${line}, the element the comment is about`
    : line;
}

/**
 * An entry's time: from the start of the Recording given a `clock`, so one
 * from before the start is negative and one after the stop is past the
 * duration; otherwise its offset from the Selection.
 */
export function formatTimelineTime(
  entry: Pick<RecordingTimelineEntry, "timestamp" | "offsetMs">,
  clock?: TimelineClock,
): string {
  return formatTimelineOffset(
    clock ? entry.timestamp - clock.startedAt : entry.offsetMs,
  );
}

export function formatTimelineOffset(offsetMs: number): string {
  const seconds = Math.round(offsetMs / 100) / 10;
  // Rounding a few milliseconds before the Selection gives -0.
  return `${(seconds === 0 ? 0 : seconds).toFixed(1)} s`;
}

function entriesNoun(count: number): string {
  return count === 1 ? "entry" : "entries";
}
