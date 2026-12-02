import type {
  ConsoleEntry,
  DiagnosticTrail,
  NetworkEntry,
} from "@fasterfixes/core";

import type { TranscriptSentence } from "./get-transcript-sentences";
import type { RecordingStep } from "./read-recording-steps";

// Steps and the Diagnostic Trail on one clock, as structured entries: every
// surface that shows the timeline renders these to its own format.

// Provisional: the target is one Feedback's whole markdown under 10,000
// tokens, to be calibrated by hand on real Recordings. Selection included.
export const RECORDING_TIMELINE_MAX_ENTRIES = 120;

type Timed = {
  /** Epoch milliseconds; a network entry sits at the start of its request. */
  timestamp: number;
  /**
   * Relative to the Selection, or to the end of a narrated Recording; a
   * narrated entry logged after the stop is positive.
   */
  offsetMs: number;
};

export type RecordingTimelineEntry =
  | (Timed & { kind: "step"; step: RecordingStep })
  | (Timed & { kind: "console"; entry: ConsoleEntry })
  | (Timed & { kind: "network"; entry: NetworkEntry })
  /** A sentence of a narrated Recording's transcript, timed at its start. */
  | (Timed & { kind: "voice"; sentence: TranscriptSentence });

export type RecordingTimeline = {
  /** In time order; an automatic timeline ends with the Selection. */
  entries: RecordingTimelineEntry[];
  /** Entries left out by the cap, from the start of the timeline. */
  droppedCount: number;
  /** Diagnostic Trail entries logged while the Reviewer wrote the comment. */
  afterSelectionCount: number;
};

type MergeRecordingTimelineInput =
  | {
      /** The automatic form's steps, which end with the Selection. */
      steps: readonly RecordingStep[];
      diagnosticTrail: DiagnosticTrail | null | undefined;
      /** Selection included. */
      maxEntries?: number;
    }
  | {
      form: "narrated";
      steps: readonly RecordingStep[];
      diagnosticTrail: DiagnosticTrail | null | undefined;
      /** Epoch milliseconds: the end of the Recording, which times the entries. */
      endedAt: number;
      /** The transcript's sentences, when it is ready. */
      sentences?: readonly TranscriptSentence[];
    };

/**
 * Merge a Recording's steps with the Diagnostic Trail in time order.
 *
 * Automatic: the steps end with the Selection. With `maxEntries`, capped so
 * the entries closest to the Selection stay; console errors and failed network
 * responses survive the cut first. Without it, every entry up to the Selection
 * is returned.
 *
 * Narrated: there is no Selection, so every step, every Trail entry and every
 * sentence is returned, uncapped, those from before the start and after the
 * stop included.
 */
export function mergeRecordingTimeline(
  input: MergeRecordingTimelineInput,
): RecordingTimeline {
  if ("form" in input) return mergeNarratedTimeline(input);
  const { steps, diagnosticTrail, maxEntries = Infinity } = input;
  const selection = steps.at(-1);
  if (!selection) {
    return { entries: [], droppedCount: 0, afterSelectionCount: 0 };
  }
  const at = (timestamp: number) => ({
    timestamp,
    offsetMs: timestamp - selection.timestamp,
  });

  // Concatenated steps first, so a sort tie puts the action before its effect.
  const all: RecordingTimelineEntry[] = [
    ...steps
      .slice(0, -1)
      .map((step) => ({ kind: "step" as const, step, ...at(step.timestamp) })),
    ...diagnosticTrailEntries(diagnosticTrail, selection.timestamp),
  ];
  const before = all
    .filter((entry) => entry.offsetMs <= 0)
    .sort((a, b) => a.timestamp - b.timestamp);
  const kept = keepClosest(before, maxEntries - 1);

  return {
    entries: [
      ...kept,
      { kind: "step", step: selection, ...at(selection.timestamp) },
    ],
    droppedCount: before.length - kept.length,
    afterSelectionCount: all.length - before.length,
  };
}

function mergeNarratedTimeline({
  steps,
  diagnosticTrail,
  endedAt,
  sentences = [],
}: {
  steps: readonly RecordingStep[];
  diagnosticTrail: DiagnosticTrail | null | undefined;
  endedAt: number;
  sentences?: readonly TranscriptSentence[];
}): RecordingTimeline {
  // Concatenated steps first, so a stable sort tie puts the action before its
  // effect.
  const entries: RecordingTimelineEntry[] = [
    ...steps.map((step) => ({
      kind: "step" as const,
      step,
      timestamp: step.timestamp,
      offsetMs: step.timestamp - endedAt,
    })),
    ...diagnosticTrailEntries(diagnosticTrail, endedAt),
    ...voiceEntries(sentences, endedAt),
  ].sort((a, b) => a.timestamp - b.timestamp);
  return { entries, droppedCount: 0, afterSelectionCount: 0 };
}

/**
 * The Diagnostic Trail and a narrated Recording's sentences as timeline
 * entries, in time order, timed from `referenceAt`: what a timeline holds when
 * a Recording cannot be read.
 */
export function mergeDiagnosticTrail(
  diagnosticTrail: DiagnosticTrail | null | undefined,
  referenceAt: number,
  sentences: readonly TranscriptSentence[] = [],
): RecordingTimelineEntry[] {
  return [
    ...diagnosticTrailEntries(diagnosticTrail, referenceAt),
    ...voiceEntries(sentences, referenceAt),
  ].sort((a, b) => a.timestamp - b.timestamp);
}

function voiceEntries(
  sentences: readonly TranscriptSentence[],
  referenceAt: number,
): RecordingTimelineEntry[] {
  return sentences.map((sentence) => ({
    kind: "voice" as const,
    sentence,
    timestamp: sentence.startedAt,
    offsetMs: sentence.startedAt - referenceAt,
  }));
}

function diagnosticTrailEntries(
  diagnosticTrail: DiagnosticTrail | null | undefined,
  referenceAt: number,
): RecordingTimelineEntry[] {
  const at = (timestamp: number) => ({
    timestamp,
    offsetMs: timestamp - referenceAt,
  });
  return [
    ...(diagnosticTrail?.network ?? []).map((entry) => ({
      kind: "network" as const,
      entry,
      ...at(entry.timestamp),
    })),
    ...(diagnosticTrail?.console ?? []).map((entry) => ({
      kind: "console" as const,
      entry,
      ...at(entry.timestamp),
    })),
  ];
}

// Fills the budget with evidence first, then with the rest, latest first.
function keepClosest(
  entries: RecordingTimelineEntry[],
  budget: number,
): RecordingTimelineEntry[] {
  if (entries.length <= budget) return entries;
  const latestFirst = [...entries].reverse();
  const kept = new Set(latestFirst.filter(isEvidence).slice(0, budget));
  for (const entry of latestFirst) {
    if (kept.size >= budget) break;
    kept.add(entry);
  }
  return entries.filter((entry) => kept.has(entry));
}

function isEvidence(entry: RecordingTimelineEntry): boolean {
  if (entry.kind === "console") return entry.entry.level === "error";
  if (entry.kind === "network") {
    return entry.entry.status === 0 || entry.entry.status >= 400;
  }
  return false;
}
