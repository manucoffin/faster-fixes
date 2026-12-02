import { describe, expect, it } from "vitest";

import {
  formatTimelineLines,
  type TimelineLeftOut,
} from "./format-timeline-lines";
import type {
  RecordingTimeline,
  RecordingTimelineEntry,
} from "./merge-recording-timeline";
import type { RecordingStep } from "./read-recording-steps";

const SELECTED_AT = 1_794_400_060_000;

const renderLines = (
  timeline: RecordingTimeline,
  leftOut: TimelineLeftOut = {
    fullLog: "The full log is in Faster Fixes.",
    diagnosticTrail: null,
  },
) => formatTimelineLines(timeline, leftOut);

const stepEntry = (
  offsetMs: number,
  fields: Partial<RecordingStep> & Pick<RecordingStep, "type">,
): RecordingTimelineEntry => ({
  kind: "step",
  timestamp: SELECTED_AT + offsetMs,
  offsetMs,
  step: {
    timestamp: SELECTED_AT + offsetMs,
    offsetMs,
    label: null,
    selector: null,
    detail: null,
    ...fields,
  },
});
const selection = stepEntry(0, {
  type: "selection",
  label: 'button "Save changes"',
  selector: "#save",
});

describe("formatTimelineLines", () => {
  it("renders a step with its offset, type, label and selector", () => {
    const lines = renderLines({
      entries: [
        stepEntry(-12_400, {
          type: "click",
          label: 'button "Save changes"',
          selector: "form.settings > button.primary",
        }),
        selection,
      ],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines[0]).toBe(
      '- -12.4 s  click button "Save changes" (form.settings > button.primary)',
    );
  });

  it("renders a step's detail and skips what it does not have", () => {
    const lines = renderLines({
      entries: [
        stepEntry(-3_000, { type: "resize", detail: "1280x720" }),
        stepEntry(-2_000, { type: "click", selector: "div.card" }),
        selection,
      ],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines.slice(0, 2)).toEqual([
      "- -3.0 s  resize 1280x720",
      "- -2.0 s  click (div.card)",
    ]);
  });

  it("words the opening step, with the page the Reviewer came from", () => {
    const lines = renderLines({
      entries: [
        stepEntry(-9_000, {
          type: "load",
          label: "Page loaded",
          detail: "/cart",
        }),
        stepEntry(-8_000, { type: "load", label: "Page reloaded" }),
        selection,
      ],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines.slice(0, 2)).toEqual([
      "- -9.0 s  Page loaded, from /cart",
      "- -8.0 s  Page reloaded",
    ]);
  });

  it("renders console and network entries as Diagnostics does, with a time in front", () => {
    const lines = renderLines({
      entries: [
        {
          kind: "network",
          timestamp: SELECTED_AT - 4_000,
          offsetMs: -4_000,
          entry: {
            method: "POST",
            url: "/api/settings",
            status: 500,
            duration: 182.4,
            timestamp: SELECTED_AT - 4_000,
          },
        },
        {
          kind: "network",
          timestamp: SELECTED_AT - 3_500,
          offsetMs: -3_500,
          entry: {
            method: "GET",
            url: "/api/ping",
            status: 0,
            duration: 10,
            timestamp: SELECTED_AT - 3_500,
          },
        },
        {
          kind: "console",
          timestamp: SELECTED_AT - 3_200,
          offsetMs: -3_200,
          entry: {
            level: "error",
            message: "Save failed:\n  500",
            timestamp: SELECTED_AT - 3_200,
          },
        },
        selection,
      ],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines.slice(0, 3)).toEqual([
      "- -4.0 s  `POST` /api/settings → 500 (182ms)",
      "- -3.5 s  `GET` /api/ping → ERR (10ms)",
      "- -3.2 s  `error` Save failed: 500",
    ]);
  });

  it("ends with the Selection line tied to the comment", () => {
    const lines = renderLines({
      entries: [stepEntry(-30, { type: "click" }), selection],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines).toEqual([
      "- 0.0 s  click",
      '- 0.0 s  selection button "Save changes" (#save), the element the comment is about',
    ]);
  });

  it("ends with an area selected, as its wording alone", () => {
    const lines = renderLines({
      entries: [stepEntry(0, { type: "selection", label: "Area selected" })],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines).toEqual(["- 0.0 s  Area selected"]);
  });

  it("says where the full log is and what the Widget left out", () => {
    const lines = renderLines(
      { entries: [selection], droppedCount: 1, afterSelectionCount: 2 },
      {
        fullLog: "The full log is in Faster Fixes.",
        diagnosticTrail: {
          console: [],
          network: [],
          leftOut: { console: 0, network: 1 },
        },
      },
    );

    expect(lines.slice(0, 2)).toEqual([
      "1 entry left out. The full log is in Faster Fixes. The Widget left out 1 network entry.",
      "2 entries after the Selection omitted.",
    ]);
  });

  it("gives no left-out line when the cut left nothing out", () => {
    const lines = renderLines(
      { entries: [selection], droppedCount: 0, afterSelectionCount: 0 },
      {
        fullLog: "The full log is in Faster Fixes.",
        diagnosticTrail: {
          console: [],
          network: [],
          leftOut: { console: 3, network: 0 },
        },
      },
    );

    expect(lines).toHaveLength(1);
  });

  it("returns no lines for an empty timeline", () => {
    expect(
      renderLines({
        entries: [],
        droppedCount: 0,
        afterSelectionCount: 0,
      }),
    ).toEqual([]);
  });
});

describe("formatTimelineLines of a sentence said", () => {
  it("quotes the sentence", () => {
    const entry: RecordingTimelineEntry = {
      kind: "voice",
      sentence: { text: "It fails here.", startedAt: 1_000, endedAt: 2_000 },
      timestamp: 1_000,
      offsetMs: -4_000,
    };

    expect(
      renderLines({
        entries: [entry],
        droppedCount: 0,
        afterSelectionCount: 0,
      }),
    ).toEqual(['- -4.0 s  said "It fails here."']);
  });
});

describe("formatTimelineLines of a repeated console entry", () => {
  const repeated = (count: number | undefined): RecordingTimelineEntry => ({
    kind: "console",
    timestamp: SELECTED_AT - 2_000,
    offsetMs: -2_000,
    entry: {
      level: "warn",
      message: "Retrying",
      timestamp: SELECTED_AT - 2_000,
      count,
    },
  });

  it("renders the entry once with its count", () => {
    const lines = renderLines({
      entries: [repeated(12), selection],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines[0]).toBe("- -2.0 s  `warn` Retrying (×12)");
  });

  it("gives no count to an entry that did not repeat", () => {
    const lines = renderLines({
      entries: [repeated(1), repeated(undefined), selection],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines.slice(0, 2)).toEqual([
      "- -2.0 s  `warn` Retrying",
      "- -2.0 s  `warn` Retrying",
    ]);
  });

  it("renders the count on the narrated clock too", () => {
    const lines = formatTimelineLines(
      { entries: [repeated(3)], droppedCount: 0, afterSelectionCount: 0 },
      { fullLog: "The full log is in Faster Fixes.", diagnosticTrail: null },
      { startedAt: SELECTED_AT - 10_000 },
    );

    expect(lines).toEqual(["- 8.0 s  `warn` Retrying (×3)"]);
  });
});

describe("formatTimelineLines on the narrated clock", () => {
  const STARTED_AT = 1_794_400_000_000;
  const ENDED_AT = STARTED_AT + 108_000;
  const narrated = (timestamp: number): RecordingTimelineEntry => ({
    kind: "step",
    timestamp,
    // Narrated offsets count back from the stop.
    offsetMs: timestamp - ENDED_AT,
    step: {
      type: "click",
      label: null,
      selector: "#buy",
      detail: null,
      timestamp,
      offsetMs: timestamp - ENDED_AT,
    },
  });
  const voice: RecordingTimelineEntry = {
    kind: "voice",
    sentence: {
      text: "This button does nothing.",
      startedAt: STARTED_AT + 4_200,
      endedAt: STARTED_AT + 6_000,
    },
    timestamp: STARTED_AT + 4_200,
    offsetMs: STARTED_AT + 4_200 - ENDED_AT,
  };

  it("counts each time from the start of the Recording", () => {
    const lines = formatTimelineLines(
      {
        entries: [narrated(STARTED_AT), voice, narrated(STARTED_AT + 75_300)],
        droppedCount: 0,
        afterSelectionCount: 0,
      },
      { fullLog: "The full log is in Faster Fixes.", diagnosticTrail: null },
      { startedAt: STARTED_AT },
    );

    expect(lines).toEqual([
      "- 0.0 s  click (#buy)",
      '- 4.2 s  said "This button does nothing."',
      "- 75.3 s  click (#buy)",
    ]);
  });

  it("gives an entry from before the start a negative time and one after the stop a time past the duration", () => {
    const lines = formatTimelineLines(
      {
        entries: [narrated(STARTED_AT - 1_500), narrated(ENDED_AT + 2_000)],
        droppedCount: 0,
        afterSelectionCount: 0,
      },
      { fullLog: "The full log is in Faster Fixes.", diagnosticTrail: null },
      { startedAt: STARTED_AT },
    );

    expect(lines).toEqual([
      "- -1.5 s  click (#buy)",
      "- 110.0 s  click (#buy)",
    ]);
  });

  it("keeps the automatic times without a clock", () => {
    const lines = renderLines({
      entries: [narrated(ENDED_AT - 3_000)],
      droppedCount: 0,
      afterSelectionCount: 0,
    });

    expect(lines).toEqual(["- -3.0 s  click (#buy)"]);
  });
});
