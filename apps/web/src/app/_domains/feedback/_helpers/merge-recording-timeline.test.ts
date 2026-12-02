import type { ConsoleEntry, NetworkEntry } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import {
  mergeDiagnosticTrail,
  mergeRecordingTimeline,
  RECORDING_TIMELINE_MAX_ENTRIES,
} from "./merge-recording-timeline";
import type { RecordingStep } from "./read-recording-steps";

const SELECTED_AT = 1_794_400_060_000;

const step = (
  type: RecordingStep["type"],
  timestamp: number,
  label: string | null = null,
): RecordingStep => ({
  type,
  timestamp,
  offsetMs: timestamp - SELECTED_AT,
  label,
  selector: null,
  detail: null,
});
const selection = step("selection", SELECTED_AT, 'button "Save changes"');
const log = (
  timestamp: number,
  level: ConsoleEntry["level"] = "log",
): ConsoleEntry => ({ level, message: `logged at ${timestamp}`, timestamp });
const request = (timestamp: number, status = 200): NetworkEntry => ({
  method: "GET",
  url: `/api/${timestamp}`,
  status,
  duration: 120,
  timestamp,
});

const kinds = (timeline: ReturnType<typeof mergeRecordingTimeline>) =>
  timeline.entries.map((entry) => entry.kind);
const timestamps = (timeline: ReturnType<typeof mergeRecordingTimeline>) =>
  timeline.entries.map((entry) => entry.timestamp);

describe("mergeRecordingTimeline", () => {
  it("puts steps, console entries and network entries in time order", () => {
    const timeline = mergeRecordingTimeline({
      steps: [
        step("click", SELECTED_AT - 9_000),
        step("click", SELECTED_AT - 3_000),
        selection,
      ],
      diagnosticTrail: {
        console: [log(SELECTED_AT - 2_000, "error")],
        network: [request(SELECTED_AT - 8_000), request(SELECTED_AT - 5_000)],
      },
    });

    expect(kinds(timeline)).toEqual([
      "step",
      "network",
      "network",
      "step",
      "console",
      "step",
    ]);
    expect(timestamps(timeline)).toEqual([
      SELECTED_AT - 9_000,
      SELECTED_AT - 8_000,
      SELECTED_AT - 5_000,
      SELECTED_AT - 3_000,
      SELECTED_AT - 2_000,
      SELECTED_AT,
    ]);
  });

  it("places a network entry at the start of its request", () => {
    // Started before the click, answered after it: it sits before the click.
    const slow = { ...request(SELECTED_AT - 4_000, 500), duration: 3_000 };
    const timeline = mergeRecordingTimeline({
      steps: [step("click", SELECTED_AT - 2_000), selection],
      diagnosticTrail: { console: [], network: [slow] },
    });

    expect(timeline.entries[0]).toEqual({
      kind: "network",
      entry: slow,
      timestamp: SELECTED_AT - 4_000,
      offsetMs: -4_000,
    });
  });

  it("gives every entry its offset from the Selection", () => {
    const timeline = mergeRecordingTimeline({
      steps: [selection],
      diagnosticTrail: { console: [log(SELECTED_AT - 1_250)], network: [] },
    });

    expect(timeline.entries.map((entry) => entry.offsetMs)).toEqual([
      -1_250, 0,
    ]);
  });

  it("puts an action before an entry logged at the same instant", () => {
    const timeline = mergeRecordingTimeline({
      steps: [step("click", SELECTED_AT - 1_000), selection],
      diagnosticTrail: {
        console: [log(SELECTED_AT - 1_000)],
        network: [request(SELECTED_AT - 1_000)],
      },
    });

    expect(kinds(timeline)).toEqual(["step", "network", "console", "step"]);
  });

  it("ends with the Selection and leaves out what was logged after it", () => {
    const timeline = mergeRecordingTimeline({
      steps: [step("click", SELECTED_AT - 1_000), selection],
      diagnosticTrail: {
        console: [log(SELECTED_AT + 500), log(SELECTED_AT - 500)],
        network: [request(SELECTED_AT + 2_000)],
      },
    });

    expect(timeline.entries.at(-1)).toEqual({
      kind: "step",
      step: selection,
      timestamp: SELECTED_AT,
      offsetMs: 0,
    });
    expect(timeline.entries).toHaveLength(3);
    expect(timeline.afterSelectionCount).toBe(2);
    expect(timeline.droppedCount).toBe(0);
  });

  it("reads a missing Diagnostic Trail as an empty one", () => {
    const timeline = mergeRecordingTimeline({
      steps: [step("click", SELECTED_AT - 1_000), selection],
      diagnosticTrail: null,
    });

    expect(kinds(timeline)).toEqual(["step", "step"]);
  });

  it("returns an empty timeline when there are no steps", () => {
    expect(
      mergeRecordingTimeline({
        steps: [],
        diagnosticTrail: { console: [log(SELECTED_AT)], network: [] },
      }),
    ).toEqual({ entries: [], droppedCount: 0, afterSelectionCount: 0 });
  });

  it("keeps the entries closest to the Selection over the cap and counts the rest", () => {
    const clicks = Array.from({ length: 300 }, (_, index) =>
      step("click", SELECTED_AT - (300 - index) * 1_000),
    );
    const timeline = mergeRecordingTimeline({
      steps: [...clicks, selection],
      diagnosticTrail: null,
      maxEntries: RECORDING_TIMELINE_MAX_ENTRIES,
    });

    expect(timeline.entries).toHaveLength(RECORDING_TIMELINE_MAX_ENTRIES);
    expect(timeline.droppedCount).toBe(
      300 - (RECORDING_TIMELINE_MAX_ENTRIES - 1),
    );
    expect(timeline.entries[0]?.offsetMs).toBe(
      -(RECORDING_TIMELINE_MAX_ENTRIES - 1) * 1_000,
    );
    expect(timeline.entries.at(-1)?.offsetMs).toBe(0);
  });

  it("keeps console errors and failed responses through the cut first", () => {
    const clicks = Array.from({ length: 200 }, (_, index) =>
      step("click", SELECTED_AT - (200 - index) * 1_000),
    );
    const early = SELECTED_AT - 500_000;
    const evidence = {
      console: [log(early, "error"), log(early + 1, "warn")],
      network: [
        request(early + 2, 500),
        request(early + 3, 0),
        request(early + 4, 200),
      ],
    };
    const timeline = mergeRecordingTimeline({
      steps: [...clicks, selection],
      diagnosticTrail: evidence,
      maxEntries: RECORDING_TIMELINE_MAX_ENTRIES,
    });

    const survivors = timeline.entries.filter((entry) => entry.kind !== "step");
    expect(survivors.map((entry) => entry.timestamp)).toEqual([
      early,
      early + 2,
      early + 3,
    ]);
    expect(timeline.entries).toHaveLength(RECORDING_TIMELINE_MAX_ENTRIES);
    expect(timeline.droppedCount).toBe(
      205 - (RECORDING_TIMELINE_MAX_ENTRIES - 1),
    );
    expect(timestamps(timeline)).toEqual(
      [...timestamps(timeline)].sort((a, b) => a - b),
    );
  });

  it("returns every entry up to the Selection when the caller sets no cap", () => {
    const clicks = Array.from({ length: 300 }, (_, index) =>
      step("click", SELECTED_AT - (300 - index) * 1_000),
    );
    const timeline = mergeRecordingTimeline({
      steps: [...clicks, selection],
      diagnosticTrail: {
        console: [log(SELECTED_AT - 400_000), log(SELECTED_AT + 1_000)],
        network: [request(SELECTED_AT - 500_000)],
      },
    });

    expect(timeline.entries).toHaveLength(303);
    expect(timeline.droppedCount).toBe(0);
    expect(timeline.afterSelectionCount).toBe(1);
    expect(timeline.entries[0]?.timestamp).toBe(SELECTED_AT - 500_000);
    expect(timeline.entries.at(-1)).toMatchObject({
      kind: "step",
      step: selection,
    });
  });
});

describe("mergeRecordingTimeline of a narrated Recording", () => {
  const STARTED_AT = SELECTED_AT - 60_000;
  const ENDED_AT = SELECTED_AT;
  const load = (timestamp: number, gapMs?: number): RecordingStep => ({
    ...step("load", timestamp, "Page loaded"),
    ...(gapMs === undefined ? {} : { gapMs }),
  });

  it("returns every step and the whole Trail in time order, with no Selection", () => {
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [
        load(STARTED_AT),
        step("click", STARTED_AT + 10_000),
        load(STARTED_AT + 30_000, 1_600),
        step("click", ENDED_AT),
      ],
      diagnosticTrail: {
        console: [log(STARTED_AT - 5_000), log(STARTED_AT + 20_000, "error")],
        network: [request(STARTED_AT + 31_000), request(ENDED_AT + 4_000)],
      },
      endedAt: ENDED_AT,
    });

    expect(
      timeline.entries.map((entry) => [entry.kind, entry.offsetMs]),
    ).toEqual([
      ["console", -65_000],
      ["step", -60_000],
      ["step", -50_000],
      ["console", -40_000],
      ["step", -30_000],
      ["network", -29_000],
      ["step", 0],
      ["network", 4_000],
    ]);
    expect(timeline.entries[4]).toMatchObject({
      kind: "step",
      step: { type: "load", gapMs: 1_600 },
    });
    expect(timeline.droppedCount).toBe(0);
    expect(timeline.afterSelectionCount).toBe(0);
  });

  it("keeps every entry after the last step", () => {
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [load(STARTED_AT), step("click", ENDED_AT - 30_000)],
      diagnosticTrail: {
        console: [log(ENDED_AT - 10_000), log(ENDED_AT + 2_000)],
        network: [],
      },
      endedAt: ENDED_AT,
    });

    expect(kinds(timeline)).toEqual(["step", "step", "console", "console"]);
  });

  it("is never capped", () => {
    const logs = Array.from(
      { length: RECORDING_TIMELINE_MAX_ENTRIES * 2 },
      (_, i) => log(STARTED_AT + i),
    );
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [load(STARTED_AT)],
      diagnosticTrail: { console: logs, network: [] },
      endedAt: ENDED_AT,
    });

    expect(timeline.entries).toHaveLength(logs.length + 1);
  });

  it("puts a step before a Trail entry logged at the same instant", () => {
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [step("click", STARTED_AT)],
      diagnosticTrail: { console: [log(STARTED_AT)], network: [] },
      endedAt: ENDED_AT,
    });

    expect(kinds(timeline)).toEqual(["step", "console"]);
  });

  it("places the sentences as voice entries in time order with the steps and the Trail", () => {
    const sentence = {
      text: "The button does nothing.",
      startedAt: STARTED_AT + 1_500,
      endedAt: STARTED_AT + 3_000,
    };
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [load(STARTED_AT), load(STARTED_AT + 2_000)],
      diagnosticTrail: { console: [log(STARTED_AT + 1_000)], network: [] },
      endedAt: ENDED_AT,
      sentences: [sentence],
    });

    expect(kinds(timeline)).toEqual(["step", "console", "voice", "step"]);
    expect(timeline.entries[2]).toEqual({
      kind: "voice",
      sentence,
      timestamp: sentence.startedAt,
      offsetMs: sentence.startedAt - ENDED_AT,
    });
  });

  it("reads a missing Diagnostic Trail as the steps alone", () => {
    const timeline = mergeRecordingTimeline({
      form: "narrated",
      steps: [load(STARTED_AT)],
      diagnosticTrail: null,
      endedAt: ENDED_AT,
    });

    expect(timestamps(timeline)).toEqual([STARTED_AT]);
  });
});

describe("mergeDiagnosticTrail", () => {
  it("puts console and network entries in time order, timed from the reference", () => {
    const entries = mergeDiagnosticTrail(
      {
        console: [log(SELECTED_AT - 1_000, "error"), log(SELECTED_AT + 2_000)],
        network: [request(SELECTED_AT - 3_000)],
      },
      SELECTED_AT,
    );

    expect(entries.map((entry) => [entry.kind, entry.offsetMs])).toEqual([
      ["network", -3_000],
      ["console", -1_000],
      ["console", 2_000],
    ]);
  });

  it("places the sentences among the Trail's entries", () => {
    const entries = mergeDiagnosticTrail(
      { console: [log(SELECTED_AT - 1_000)], network: [] },
      SELECTED_AT,
      [{ text: "Here.", startedAt: SELECTED_AT - 2_000, endedAt: SELECTED_AT }],
    );

    expect(entries.map((entry) => [entry.kind, entry.offsetMs])).toEqual([
      ["voice", -2_000],
      ["console", -1_000],
    ]);
  });

  it("reads a missing Diagnostic Trail as no entries", () => {
    expect(mergeDiagnosticTrail(null, SELECTED_AT)).toEqual([]);
  });
});
