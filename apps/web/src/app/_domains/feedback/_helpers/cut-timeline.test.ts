import type { ConsoleEntry, NetworkEntry } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { cutTimeline } from "./cut-timeline";
import type { RecordingTimelineEntry } from "./merge-recording-timeline";

const step = (timestamp: number): RecordingTimelineEntry => ({
  kind: "step",
  timestamp,
  offsetMs: timestamp,
  step: {
    type: "click",
    timestamp,
    offsetMs: timestamp,
    label: null,
    selector: null,
    detail: null,
  },
});
const voice = (timestamp: number): RecordingTimelineEntry => ({
  kind: "voice",
  timestamp,
  offsetMs: timestamp,
  sentence: { text: "It breaks.", startedAt: timestamp, endedAt: timestamp },
});
const log = (
  timestamp: number,
  level: ConsoleEntry["level"],
): RecordingTimelineEntry => ({
  kind: "console",
  timestamp,
  offsetMs: timestamp,
  entry: { level, message: "m", timestamp },
});
const request = (timestamp: number, status: number): RecordingTimelineEntry => {
  const entry: NetworkEntry = {
    method: "GET",
    url: "/",
    status,
    duration: 1,
    timestamp,
  };
  return { kind: "network", timestamp, offsetMs: timestamp, entry };
};

// Every entry weighs one character, so the budget is the number kept.
const count = ({ entries }: { entries: RecordingTimelineEntry[] }) =>
  entries.length;
const timestamps = (entries: RecordingTimelineEntry[]) =>
  entries.map((entry) => entry.timestamp);

const timeline = [
  step(1),
  log(2, "error"),
  request(3, 200),
  log(4, "info"),
  request(5, 0),
  log(6, "warn"),
  voice(7),
  log(8, "debug"),
  request(9, 404),
  log(10, "log"),
  request(11, 302),
  step(12),
];

describe("cutTimeline", () => {
  it.each([
    {
      name: "under budget, nothing changes",
      budget: 12,
      kept: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    },
    {
      name: "the lower class goes first, oldest first",
      budget: 10,
      kept: [1, 2, 5, 6, 7, 8, 9, 10, 11, 12],
    },
    {
      name: "the whole lower class before any of the upper",
      budget: 7,
      kept: [1, 2, 5, 6, 7, 9, 12],
    },
    {
      name: "then the upper class, oldest first",
      budget: 5,
      kept: [1, 6, 7, 9, 12],
    },
    {
      name: "steps and sentences stay, over budget",
      budget: 1,
      kept: [1, 7, 12],
    },
  ])("$name", ({ budget, kept }) => {
    const cut = cutTimeline(timeline, budget, count);

    expect(timestamps(cut.entries)).toEqual(kept);
    expect(cut.leftOutCount).toBe(timeline.length - kept.length);
  });

  it("measures the left-out count with what stays", () => {
    const cut = cutTimeline(
      timeline,
      11,
      ({ entries, leftOutCount }) =>
        entries.length + (leftOutCount > 0 ? 1 : 0),
    );

    expect(cut.leftOutCount).toBe(2);
    expect(timestamps(cut.entries)).toEqual([1, 2, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("returns an empty timeline as is", () => {
    expect(cutTimeline([], 0, count)).toEqual({
      entries: [],
      leftOutCount: 0,
    });
  });
});
