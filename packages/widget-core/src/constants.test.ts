import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_LABELS } from "./constants.js";

describe("DEFAULT_LABELS", () => {
  const { pinAriaLabel, recordingIncluded } = DEFAULT_LABELS;
  const textLabels = Object.fromEntries(
    Object.entries(DEFAULT_LABELS).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );

  it.each(Object.entries(textLabels))(
    "%s is a non-empty string",
    (_, value) => {
      expect(typeof value).toBe("string");
      expect(value.trim()).not.toBe("");
    },
  );

  it("interpolates the comment excerpt into the pin aria-label", () => {
    expect(pinAriaLabel("Button overlaps the footer")).toBe(
      "Feedback: Button overlaps the footer",
    );
  });

  it.each([
    [1, "Includes the last second on this page."],
    [3, "Includes the last 3 seconds on this page."],
    [29, "Includes the last 29 seconds on this page."],
    [30, "Includes the last minute on this page."],
    [60, "Includes the last minute on this page."],
  ])("states a %s second Recording as %j", (seconds, line) => {
    expect(recordingIncluded(seconds)).toBe(line);
  });

  it("holds the 36 narrated Recording keys", () => {
    expect(
      Object.keys(DEFAULT_LABELS).filter((key) => key.startsWith("narrated")),
    ).toHaveLength(36);
  });

  it.each([
    [1, "Up to 1 minute. You can discard it before sending."],
    [5, "Up to 5 minutes. You can discard it before sending."],
  ])("states a %s minute maximum as %j", (maxMinutes, line) => {
    expect(DEFAULT_LABELS.narratedLimits(maxMinutes)).toBe(line);
  });

  it.each([
    [0, "0 s"],
    [42, "42 s"],
    [60, "1 min"],
    [102, "1 min 42 s"],
    [300, "5 min"],
  ])("formats a %s second narrated Recording as %j", (seconds, duration) => {
    expect(DEFAULT_LABELS.narratedDuration(seconds)).toBe(duration);
  });

  it("builds the fallback title from the formatted duration", () => {
    const { narratedDuration, narratedFallbackTitle } = DEFAULT_LABELS;

    expect(narratedFallbackTitle(narratedDuration(102))).toBe(
      "Recording, 1 min 42 s",
    );
  });

  it("interpolates the time left and the upload progress", () => {
    expect(DEFAULT_LABELS.narratedTimeLeft(15)).toBe("15 s left");
    expect(DEFAULT_LABELS.narratedSending(42)).toBe("Sending recording, 42%");
  });

  it("uses no exclamation mark or em dash", () => {
    const values = [
      ...Object.values(textLabels),
      pinAriaLabel("excerpt"),
      recordingIncluded(3),
      recordingIncluded(60),
      DEFAULT_LABELS.narratedLimits(5),
      DEFAULT_LABELS.narratedTimeLeft(15),
      DEFAULT_LABELS.narratedDuration(102),
      DEFAULT_LABELS.narratedFallbackTitle("1 min 42 s"),
      DEFAULT_LABELS.narratedSending(42),
    ];

    for (const value of values) {
      expect(value).not.toMatch(/[!—]/);
    }
  });
});

describe("DEFAULT_LABELS for Attachments", () => {
  it.each([
    [
      DEFAULT_LABELS.attachmentTypeRefused,
      "setup.exe was not added. This file type is not supported.",
      "setup.exe",
    ],
    [
      DEFAULT_LABELS.attachmentTooLarge,
      "brief.pdf was not added. Files other than images must be 4 MB or less.",
      "brief.pdf",
    ],
    [
      DEFAULT_LABELS.attachmentFailed,
      "brief.pdf could not be added.",
      "brief.pdf",
    ],
    [DEFAULT_LABELS.removeAttachment, "Remove brief.pdf", "brief.pdf"],
    [
      DEFAULT_LABELS.attachmentGifTooLarge,
      "loop.gif was not added. GIF files must be 4 MB or less.",
      "loop.gif",
    ],
    [
      DEFAULT_LABELS.attachmentResizeFailed,
      "photo.png was not added. This image could not be resized.",
      "photo.png",
    ],
  ])("names the file in its sentence", (label, sentence, name) => {
    expect(label(name)).toBe(sentence);
  });
});

describe("DEFAULT_LABELS.attachmentResized", () => {
  it("gives the new name and the original size", () => {
    expect(DEFAULT_LABELS.attachmentResized("photo.jpg", "9.2 MB")).toBe(
      "photo.jpg was resized from 9.2 MB to fit the 4 MB limit.",
    );
  });
});

describe("replyTime", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [0, "just now"],
    [59, "just now"],
    [60, "1 minute ago"],
    [125, "2 minutes ago"],
    [3_600, "1 hour ago"],
    [3 * 3_600 + 59 * 60, "3 hours ago"],
    [86_400, "1 day ago"],
    [6 * 86_400, "6 days ago"],
    [45 * 86_400, "1 month ago"],
    [400 * 86_400, "1 year ago"],
    [800 * 86_400, "2 years ago"],
  ])("states a Reply written %s seconds ago as %j", (seconds, line) => {
    expect(DEFAULT_LABELS.replyTime(before(seconds))).toBe(line);
  });

  it("states a date ahead of the device's clock as just now", () => {
    expect(DEFAULT_LABELS.replyTime(before(-120))).toBe("just now");
  });
});
