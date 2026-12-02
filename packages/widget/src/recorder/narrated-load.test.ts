import { describe, expect, it } from "vitest";

import {
  type NarratedLoadDecision,
  decideNarratedLoad,
  narratedStoppedByItselfAt,
} from "./narrated-load.js";
import {
  NARRATED_STORE_LIFETIME_MS,
  type NarratedState,
} from "./narrated-store.js";

const STARTED_AT = 1_000_000;
const MAX_SECONDS = 300;
const BEFORE_MAXIMUM = STARTED_AT + MAX_SECONDS * 1_000 - 1;
const AT_MAXIMUM = STARTED_AT + MAX_SECONDS * 1_000;
const BEFORE_LIFETIME = STARTED_AT + NARRATED_STORE_LIFETIME_MS - 1;
const AT_LIFETIME = STARTED_AT + NARRATED_STORE_LIFETIME_MS;

type Case = {
  state: NarratedState;
  now: number;
  isRecordingTab: boolean;
  liveElsewhere: boolean;
  expected: NarratedLoadDecision;
};

const cases: Case[] = [
  // recording
  {
    state: "recording",
    now: BEFORE_MAXIMUM,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "resume",
  },
  {
    state: "recording",
    now: AT_MAXIMUM,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "stoppedByItself",
  },
  {
    state: "recording",
    now: BEFORE_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "stoppedByItself",
  },
  {
    state: "recording",
    now: AT_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "stoppedByItself",
  },
  {
    state: "recording",
    now: BEFORE_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: true,
    expected: "nothing",
  },
  {
    state: "recording",
    now: BEFORE_MAXIMUM,
    isRecordingTab: true,
    liveElsewhere: true,
    expected: "nothing",
  },
  {
    state: "recording",
    now: BEFORE_LIFETIME,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "stoppedByItself",
  },
  {
    state: "recording",
    now: AT_LIFETIME,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "nothing",
  },
  {
    state: "recording",
    now: AT_LIFETIME,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "nothing",
  },
  // stopped
  {
    state: "stopped",
    now: BEFORE_MAXIMUM,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "unsent",
  },
  {
    state: "stopped",
    now: AT_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "unsent",
  },
  {
    state: "stopped",
    now: BEFORE_LIFETIME,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "unsent",
  },
  {
    state: "stopped",
    now: BEFORE_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: true,
    expected: "nothing",
  },
  {
    state: "stopped",
    now: AT_LIFETIME,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "nothing",
  },
  // sendRequested
  {
    state: "sendRequested",
    now: BEFORE_MAXIMUM,
    isRecordingTab: true,
    liveElsewhere: false,
    expected: "resumeUpload",
  },
  {
    state: "sendRequested",
    now: AT_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "resumeUpload",
  },
  {
    state: "sendRequested",
    now: BEFORE_LIFETIME,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "resumeUpload",
  },
  {
    state: "sendRequested",
    now: BEFORE_MAXIMUM,
    isRecordingTab: false,
    liveElsewhere: true,
    expected: "nothing",
  },
  {
    state: "sendRequested",
    now: AT_LIFETIME,
    isRecordingTab: false,
    liveElsewhere: false,
    expected: "nothing",
  },
];

describe("decideNarratedLoad", () => {
  it.each(cases)(
    "$state at $now, recording tab $isRecordingTab, live elsewhere $liveElsewhere: $expected",
    ({ state, now, isRecordingTab, liveElsewhere, expected }) => {
      expect(
        decideNarratedLoad({
          stored: {
            state,
            startedAt: STARTED_AT,
            maxDurationSeconds: MAX_SECONDS,
          },
          now,
          isRecordingTab,
          liveElsewhere,
        }),
      ).toBe(expected);
    },
  );

  it.each([
    { isRecordingTab: true, liveElsewhere: false },
    { isRecordingTab: false, liveElsewhere: true },
  ])("does nothing when nothing is stored (%o)", (tab) => {
    expect(decideNarratedLoad({ stored: null, now: STARTED_AT, ...tab })).toBe(
      "nothing",
    );
  });

  it("counts the maximum stored at the start", () => {
    expect(
      decideNarratedLoad({
        stored: {
          state: "recording",
          startedAt: STARTED_AT,
          maxDurationSeconds: 60,
        },
        now: STARTED_AT + 60_000,
        isRecordingTab: true,
        liveElsewhere: false,
      }),
    ).toBe("stoppedByItself");
  });
});

describe("narratedStoppedByItselfAt", () => {
  const recording = { startedAt: STARTED_AT, maxDurationSeconds: MAX_SECONDS };

  it("stops at the last event when it comes after the audio", () => {
    expect(
      narratedStoppedByItselfAt({
        ...recording,
        events: [
          { timestamp: STARTED_AT + 5_000 },
          { timestamp: STARTED_AT + 42_000 },
        ],
        audio: [{ startedAt: STARTED_AT + 100, durationMs: 30_000 }],
      }),
    ).toBe(STARTED_AT + 42_000);
  });

  it("stops at the end of the last audio segment when it comes after the events", () => {
    expect(
      narratedStoppedByItselfAt({
        ...recording,
        events: [{ timestamp: STARTED_AT + 20_000 }],
        audio: [
          { startedAt: STARTED_AT + 100, durationMs: 15_000 },
          { startedAt: STARTED_AT + 30_000, durationMs: 9_500 },
        ],
      }),
    ).toBe(STARTED_AT + 39_500);
  });

  it("caps the stop at the start plus the maximum duration", () => {
    expect(
      narratedStoppedByItselfAt({
        ...recording,
        events: [{ timestamp: AT_MAXIMUM + 60_000 }],
        audio: [
          { startedAt: STARTED_AT, durationMs: MAX_SECONDS * 1_000 + 2_000 },
        ],
      }),
    ).toBe(AT_MAXIMUM);
  });

  it("stops at the last event for a Recording with no audio", () => {
    expect(
      narratedStoppedByItselfAt({
        ...recording,
        events: [
          { timestamp: STARTED_AT + 12_000 },
          { timestamp: STARTED_AT + 3_000 },
        ],
        audio: [],
      }),
    ).toBe(STARTED_AT + 12_000);
  });

  it("stops at the start when nothing was captured", () => {
    expect(
      narratedStoppedByItselfAt({
        ...recording,
        events: [{}, null],
        audio: [],
      }),
    ).toBe(STARTED_AT);
  });
});
