import { describe, expect, it } from "vitest";

import {
  getTranscriptSentences,
  readAudioMap,
  readTranscriptSentences,
  readTranscriptState,
} from "./get-transcript-sentences";

const T0 = 1_760_000_000_000;

// Two parts: 4 s of voice, a 10 s page-load gap, then 3 s of voice.
const AUDIO_MAP = [
  { offsetMs: 0, startedAt: T0, durationMs: 4000 },
  { offsetMs: 4000, startedAt: T0 + 14_000, durationMs: 3000 },
];

describe("getTranscriptSentences", () => {
  it("moves a sentence of the first part by the part's start", () => {
    expect(
      getTranscriptSentences(
        [{ text: "The button is broken.", startMs: 500, endMs: 2500 }],
        AUDIO_MAP,
      ),
    ).toEqual([
      {
        text: "The button is broken.",
        startedAt: T0 + 500,
        endedAt: T0 + 2500,
      },
    ]);
  });

  it("puts a sentence after a page-load gap on the wall clock", () => {
    expect(
      getTranscriptSentences(
        [{ text: "And here too.", startMs: 4500, endMs: 6000 }],
        AUDIO_MAP,
      ),
    ).toEqual([
      { text: "And here too.", startedAt: T0 + 14_500, endedAt: T0 + 16_000 },
    ]);
  });

  it("ends a sentence that runs over the end of its part with that part", () => {
    expect(
      getTranscriptSentences(
        [{ text: "Across the reload.", startMs: 3000, endMs: 5000 }],
        AUDIO_MAP,
      ),
    ).toEqual([
      { text: "Across the reload.", startedAt: T0 + 3000, endedAt: T0 + 4000 },
    ]);
  });

  it("clamps a sentence past the end of the file into the last part", () => {
    expect(
      getTranscriptSentences(
        [{ text: "Late.", startMs: 6900, endMs: 7400 }],
        AUDIO_MAP,
      ),
    ).toEqual([
      { text: "Late.", startedAt: T0 + 16_900, endedAt: T0 + 17_000 },
    ]);
  });

  it("trims the text, drops blank sentences and sorts by start", () => {
    expect(
      getTranscriptSentences(
        [
          { text: " Second. ", startMs: 2000, endMs: 3000 },
          { text: "   ", startMs: 1500, endMs: 1800 },
          { text: "First.", startMs: 0, endMs: 1000 },
        ],
        AUDIO_MAP,
      ).map((sentence) => sentence.text),
    ).toEqual(["First.", "Second."]);
  });

  it("gives no sentence with an empty audio map", () => {
    expect(
      getTranscriptSentences([{ text: "Lost.", startMs: 0, endMs: 1 }], []),
    ).toEqual([]);
  });
});

describe("readAudioMap", () => {
  it("reads a stored audio map", () => {
    expect(readAudioMap(AUDIO_MAP)).toEqual(AUDIO_MAP);
  });

  it("gives null for an absent, empty or malformed value", () => {
    expect(readAudioMap(null)).toBeNull();
    expect(readAudioMap([])).toBeNull();
    expect(readAudioMap([{ offsetMs: "0" }])).toBeNull();
  });
});

describe("readTranscriptSentences", () => {
  it("reads stored sentences", () => {
    const sentences = [{ text: "Hi.", startedAt: T0, endedAt: T0 + 500 }];
    expect(readTranscriptSentences(sentences)).toEqual(sentences);
  });

  it("reads a malformed value as no sentences", () => {
    expect(readTranscriptSentences([{ text: "Hi." }])).toEqual([]);
    expect(readTranscriptSentences(null)).toEqual([]);
  });
});

describe("readTranscriptState", () => {
  it("reads each known state", () => {
    for (const state of ["pending", "ready", "empty", "unavailable"]) {
      expect(readTranscriptState(state)).toBe(state);
    }
  });

  it("reads an unknown state as unavailable", () => {
    expect(readTranscriptState("lost")).toBe("unavailable");
  });
});
