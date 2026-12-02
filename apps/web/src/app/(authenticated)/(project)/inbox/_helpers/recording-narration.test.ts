import { mergeRecordingTimeline } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import type { RecordingStep } from "@/app/_domains/feedback/_helpers/read-recording-steps";
import { describe, expect, it } from "vitest";
import {
  isInPageLoadGap,
  nextSilenceSkip,
  recordingCaptionAt,
  recordingPageLoadNotches,
  recordingSpeechBand,
} from "./recording-narration";

const STARTED_AT = 1_794_400_000_000;
const clock = { startedAt: STARTED_AT, durationMs: 10_000 };

const load = (at: number, gapMs?: number): RecordingStep => ({
  type: "load",
  timestamp: STARTED_AT + at,
  offsetMs: at - clock.durationMs,
  label: "Page loaded",
  selector: null,
  detail: null,
  ...(gapMs === undefined ? {} : { gapMs }),
});

const sentence = (text: string, from: number, to: number) => ({
  text,
  startedAt: STARTED_AT + from,
  endedAt: STARTED_AT + to,
});

// Loaded at 0, loaded again at 6 s after 1.6 s not recorded; a sentence from
// 1 s to 3 s and another from 7 s to 8 s.
const { entries } = mergeRecordingTimeline({
  form: "narrated",
  steps: [load(0), load(6_000, 1_600)],
  diagnosticTrail: null,
  endedAt: STARTED_AT + clock.durationMs,
  sentences: [
    sentence("Watch the button.", 1_000, 3_000),
    sentence("Nothing happens.", 7_000, 8_000),
  ],
});

const withoutSentences = mergeRecordingTimeline({
  form: "narrated",
  steps: [load(0)],
  diagnosticTrail: null,
  endedAt: STARTED_AT + clock.durationMs,
}).entries;

describe("recordingCaptionAt", () => {
  it("is the sentence whose start and end contain the playhead", () => {
    expect(recordingCaptionAt(entries, clock, 1_000)).toBe("Watch the button.");
    expect(recordingCaptionAt(entries, clock, 2_999)).toBe("Watch the button.");
    expect(recordingCaptionAt(entries, clock, 7_500)).toBe("Nothing happens.");
  });

  it("is none between sentences, before the first and after the last", () => {
    expect(recordingCaptionAt(entries, clock, 999)).toBeNull();
    expect(recordingCaptionAt(entries, clock, 3_000)).toBeNull();
    expect(recordingCaptionAt(entries, clock, 5_000)).toBeNull();
    expect(recordingCaptionAt(entries, clock, 9_000)).toBeNull();
  });

  it("is none with no sentences", () => {
    expect(recordingCaptionAt(withoutSentences, clock, 2_000)).toBeNull();
  });
});

describe("recordingSpeechBand", () => {
  it("is one segment per sentence along the duration", () => {
    expect(recordingSpeechBand(entries, clock)).toEqual([
      { start: 0.1, end: 0.3 },
      { start: 0.7, end: 0.8 },
    ]);
  });

  it("clamps a sentence to the Recording's bounds and drops one outside", () => {
    const band = recordingSpeechBand(
      mergeRecordingTimeline({
        form: "narrated",
        steps: [],
        diagnosticTrail: null,
        endedAt: STARTED_AT + clock.durationMs,
        sentences: [
          sentence("Before.", -2_000, 1_000),
          sentence("After.", 9_000, 12_000),
          sentence("Past the end.", 11_000, 12_000),
        ],
      }).entries,
      clock,
    );
    expect(band).toEqual([
      { start: 0, end: 0.1 },
      { start: 0.9, end: 1 },
    ]);
  });

  it("is empty with no sentences or no duration", () => {
    expect(recordingSpeechBand(withoutSentences, clock)).toEqual([]);
    expect(recordingSpeechBand(entries, { ...clock, durationMs: 0 })).toEqual(
      [],
    );
  });
});

describe("recordingPageLoadNotches", () => {
  it("spans each gap after the first load and ends on the load", () => {
    expect(recordingPageLoadNotches(entries, clock)).toEqual([
      {
        startTime: 4_400,
        time: 6_000,
        start: 0.44,
        end: 0.6,
        text: "Page loaded. 1.6 s not recorded.",
      },
    ]);
  });

  it("has no notch for the first load", () => {
    expect(recordingPageLoadNotches(withoutSentences, clock)).toEqual([]);
  });

  it("starts a gap reaching before the Recording at its start", () => {
    const [notch] = recordingPageLoadNotches(
      mergeRecordingTimeline({
        form: "narrated",
        steps: [load(0), load(500, 2_000)],
        diagnosticTrail: null,
        endedAt: STARTED_AT + clock.durationMs,
      }).entries,
      clock,
    );
    expect(notch).toMatchObject({ startTime: 0, time: 500, start: 0 });
  });
});

describe("isInPageLoadGap", () => {
  const notches = recordingPageLoadNotches(entries, clock);

  it("is true from the gap's start until the load", () => {
    expect(isInPageLoadGap(notches, 4_400)).toBe(true);
    expect(isInPageLoadGap(notches, 5_999)).toBe(true);
  });

  it("is false before the gap, on the load and after it", () => {
    expect(isInPageLoadGap(notches, 4_399)).toBe(false);
    expect(isInPageLoadGap(notches, 6_000)).toBe(false);
    expect(isInPageLoadGap([], 5_000)).toBe(false);
  });
});

describe("nextSilenceSkip", () => {
  const longClock = { startedAt: STARTED_AT, durationMs: 30_000 };
  const timeline = ({
    steps = [load(0)],
    sentences = [],
    console = [],
    network = [],
  }: {
    steps?: RecordingStep[];
    sentences?: ReturnType<typeof sentence>[];
    console?: { level: "log" | "warn" | "error"; at: number }[];
    network?: { status: number; at: number }[];
  }) =>
    mergeRecordingTimeline({
      form: "narrated",
      steps,
      diagnosticTrail: {
        console: console.map(({ level, at }) => ({
          level,
          message: "Something happened",
          timestamp: STARTED_AT + at,
        })),
        network: network.map(({ status, at }) => ({
          method: "GET",
          url: "/api/items",
          status,
          duration: 20,
          timestamp: STARTED_AT + at,
        })),
      },
      endedAt: STARTED_AT + longClock.durationMs,
      sentences,
    }).entries;
  const skip = (
    entries: ReturnType<typeof timeline>,
    time: number,
    transcriptState:
      | "ready"
      | "pending"
      | "empty"
      | "unavailable"
      | null = "ready",
  ) => nextSilenceSkip({ entries, clock: longClock, transcriptState, time });

  const speech = timeline({
    sentences: [
      sentence("Watch the button.", 1_000, 3_000),
      sentence("Nothing happens.", 10_000, 12_000),
    ],
  });

  it("jumps a silence to the lead before the next sentence", () => {
    expect(skip(speech, 3_000)).toBe(9_500);
    expect(skip(speech, 6_000)).toBe(9_500);
  });

  it("plays on while a sentence is said", () => {
    expect(skip(speech, 1_000)).toBeNull();
    expect(skip(speech, 11_999)).toBeNull();
  });

  it("plays a silence no longer than the minimum", () => {
    expect(skip(speech, 8_000)).toBeNull();
    expect(skip(speech, 9_500)).toBeNull();
    expect(skip(speech, 7_999)).toBe(9_500);
  });

  it("jumps the silence before the first thing said or done", () => {
    const entries = timeline({
      steps: [],
      sentences: [sentence("Hello.", 5_000, 6_000)],
    });
    expect(skip(entries, 0)).toBe(4_500);
  });

  it("plays a trailing silence, with nothing to land before", () => {
    expect(skip(speech, 20_000)).toBeNull();
  });

  it("is held by a step", () => {
    const entries = timeline({
      steps: [load(0), { ...load(6_000), type: "click", label: '"Save"' }],
      sentences: [sentence("Nothing happens.", 10_000, 12_000)],
    });
    expect(skip(entries, 3_000)).toBe(5_500);
    expect(skip(entries, 6_000)).toBe(9_500);
  });

  it("jumps a page-load gap like any silence, landing before the load", () => {
    const entries = timeline({
      steps: [load(0), load(8_000, 5_000)],
      sentences: [sentence("Watch the button.", 1_000, 2_000)],
    });
    expect(skip(entries, 3_000)).toBe(7_500);
  });

  it("is held by console errors, warnings and failed requests", () => {
    expect(
      skip(timeline({ console: [{ level: "error", at: 6_000 }] }), 1_000),
    ).toBe(5_500);
    expect(
      skip(timeline({ console: [{ level: "warn", at: 6_000 }] }), 1_000),
    ).toBe(5_500);
    expect(
      skip(timeline({ network: [{ status: 500, at: 6_000 }] }), 1_000),
    ).toBe(5_500);
    expect(skip(timeline({ network: [{ status: 0, at: 6_000 }] }), 1_000)).toBe(
      5_500,
    );
  });

  it("is never held by plain console messages or successful requests", () => {
    const entries = timeline({
      console: [2_000, 4_000, 6_000].map((at) => ({ level: "log", at })),
      network: [3_000, 5_000, 7_000].map((at) => ({ status: 200, at })),
      sentences: [sentence("Nothing happens.", 10_000, 12_000)],
    });
    expect(skip(entries, 1_000)).toBe(9_500);
  });

  it("never jumps without a ready transcript", () => {
    for (const state of ["pending", "empty", "unavailable", null] as const) {
      expect(skip(speech, 3_000, state)).toBeNull();
    }
  });
});
