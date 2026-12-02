import type { RecordingTimelineEntry } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import { describe, expect, it } from "vitest";
import {
  recordingTranscriptNotice,
  recordingTranscriptText,
} from "./recording-transcript";

function voice(text: string, startedAt: number): RecordingTimelineEntry {
  return {
    kind: "voice",
    timestamp: startedAt,
    offsetMs: startedAt - 10_000,
    sentence: { text, startedAt, endedAt: startedAt + 500 },
  };
}

const step: RecordingTimelineEntry = {
  kind: "step",
  timestamp: 1_500,
  offsetMs: -8_500,
  step: {
    type: "click",
    timestamp: 1_500,
    offsetMs: -8_500,
    label: "Save",
    selector: null,
    detail: null,
  },
};

describe("recordingTranscriptNotice", () => {
  it.each([true, false])(
    "shows nothing for a ready transcript (transcribes: %s)",
    (transcribes) => {
      expect(
        recordingTranscriptNotice({ state: "ready" }, transcribes),
      ).toBeNull();
    },
  );

  it.each([true, false])(
    "says a pending transcript is coming, with no button (transcribes: %s)",
    (transcribes) => {
      expect(
        recordingTranscriptNotice({ state: "pending" }, transcribes),
      ).toEqual({ line: "Transcription in progress.", action: null });
    },
  );

  it.each([true, false])(
    "says no speech was detected, with no button (transcribes: %s)",
    (transcribes) => {
      expect(
        recordingTranscriptNotice({ state: "empty" }, transcribes),
      ).toEqual({ line: "No speech detected.", action: null });
    },
  );

  it.each([true, false])(
    "offers Retry on an unavailable transcript (transcribes: %s)",
    (transcribes) => {
      expect(
        recordingTranscriptNotice({ state: "unavailable" }, transcribes),
      ).toEqual({ line: "The transcript is unavailable.", action: "retry" });
    },
  );

  it("offers Transcribe with no transcript on an instance that transcribes", () => {
    expect(recordingTranscriptNotice(null, true)).toEqual({
      line: "This recording has no transcript.",
      action: "transcribe",
    });
  });

  it("shows nothing with no transcript on an instance that does not transcribe", () => {
    expect(recordingTranscriptNotice(null, false)).toBeNull();
  });
});

describe("recordingTranscriptText", () => {
  it("builds the excerpt from the first sentences and the whole text from all", () => {
    const entries = [
      voice("One.", 1_000),
      step,
      voice("Two.", 2_000),
      voice("Three.", 3_000),
      voice("Four.", 4_000),
    ];
    expect(recordingTranscriptText(entries)).toEqual({
      excerpt: "One. Two. Three.",
      full: "One. Two. Three. Four.",
    });
  });

  it("gives the whole text as the excerpt when it is short", () => {
    expect(recordingTranscriptText([voice(" Only one. ", 1_000)])).toEqual({
      excerpt: "Only one.",
      full: "Only one.",
    });
  });

  it("answers null with no sentence", () => {
    expect(recordingTranscriptText([step])).toBeNull();
    expect(recordingTranscriptText([voice("  ", 1_000)])).toBeNull();
  });
});
