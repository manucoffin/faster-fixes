import { describe, expect, it } from "vitest";
import {
  formatNarratedRecordingLabel,
  getFeedbackTitle,
  readFeedbackTitle,
  readTitleFirstSentence,
} from "./get-feedback-title";

describe("getFeedbackTitle", () => {
  it("returns the description when there is one", () => {
    expect(
      getFeedbackTitle({
        description: "The button is cut",
        recordingDurationMs: 108_000,
      }),
    ).toBe("The button is cut");
  });

  it("returns the narrated Recording label when the description is empty", () => {
    expect(
      getFeedbackTitle({ description: "", recordingDurationMs: 108_000 }),
    ).toBe("Narrated recording, 1 min 48 s");
  });

  it("treats a whitespace-only description as empty", () => {
    expect(
      getFeedbackTitle({ description: "  \n", recordingDurationMs: 42_000 }),
    ).toBe("Narrated recording, 42 s");
  });

  it("names the Recording without a duration when none is stored", () => {
    expect(getFeedbackTitle({ description: "" })).toBe("Narrated recording");
    expect(
      getFeedbackTitle({ description: "", recordingDurationMs: null }),
    ).toBe("Narrated recording");
  });
});

describe("getFeedbackTitle with a first sentence", () => {
  it("prefers the written note to the first sentence", () => {
    expect(
      getFeedbackTitle({
        description: "The button is cut",
        recordingDurationMs: 108_000,
        firstSentence: "Look at this header.",
      }),
    ).toBe("The button is cut");
  });

  it("returns the first sentence when there is no note", () => {
    expect(
      getFeedbackTitle({
        description: "",
        recordingDurationMs: 108_000,
        firstSentence: "Look at this header.",
      }),
    ).toBe("Look at this header.");
  });

  it.each([[""], ["   "], [null], [undefined]])(
    "falls back to the label when the first sentence is %j",
    (firstSentence) => {
      expect(
        getFeedbackTitle({
          description: "",
          recordingDurationMs: 108_000,
          firstSentence,
        }),
      ).toBe("Narrated recording, 1 min 48 s");
    },
  );
});

describe("formatNarratedRecordingLabel", () => {
  it.each([
    [400, "Narrated recording, 1 s"],
    [42_400, "Narrated recording, 42 s"],
    [59_600, "Narrated recording, 1 min"],
    [120_000, "Narrated recording, 2 min"],
    [108_000, "Narrated recording, 1 min 48 s"],
    [300_000, "Narrated recording, 5 min"],
  ])("formats %i ms as %s", (durationMs, label) => {
    expect(formatNarratedRecordingLabel(durationMs)).toBe(label);
  });

  it("drops a zero duration", () => {
    expect(formatNarratedRecordingLabel(0)).toBe("Narrated recording");
  });
});

describe("readFeedbackTitle", () => {
  it.each([
    [{ description: "The button is cut", firstSentence: "Look." }, "note"],
    [
      { description: "", firstSentence: "Look at this header." },
      "firstSentence",
    ],
    [
      { description: " ", firstSentence: "", recordingDurationMs: 1000 },
      "label",
    ],
  ] as const)("names the source of %j as %s", (feedback, source) => {
    const title = readFeedbackTitle(feedback);
    expect(title.source).toBe(source);
    expect(title.text).toBe(getFeedbackTitle(feedback));
  });
});

describe("readTitleFirstSentence", () => {
  it("returns the stored first sentence of a ready transcript", () => {
    expect(
      readTitleFirstSentence({
        state: "ready",
        firstSentence: "The total is wrong.",
      }),
    ).toBe("The total is wrong.");
  });

  it.each(["pending", "empty", "unavailable"])(
    "returns null for a %s transcript",
    (state) => {
      expect(
        readTitleFirstSentence({ state, firstSentence: "Stale sentence." }),
      ).toBeNull();
    },
  );

  it("returns null when there is no transcript", () => {
    expect(readTitleFirstSentence(null)).toBeNull();
    expect(readTitleFirstSentence(undefined)).toBeNull();
  });
});
