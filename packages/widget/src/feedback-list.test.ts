import { DEFAULT_LABELS } from "@fasterfixes/core";
import type { FeedbackItem, FeedbackStatus } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { listedFeedback, pagePath, rowLabel } from "./feedback-list.js";

function item(id: string, status: FeedbackStatus) {
  return { id, status } as FeedbackItem;
}

describe("listedFeedback", () => {
  const items = [
    item("new", "new"),
    item("progress", "in_progress"),
    item("resolved", "resolved"),
    item("closed", "closed"),
  ];

  it("hides resolved and closed items by default", () => {
    expect(listedFeedback(items, false).map(({ id }) => id)).toEqual([
      "new",
      "progress",
    ]);
  });

  it("lists every item when resolved ones are shown", () => {
    expect(listedFeedback(items, true)).toEqual(items);
  });
});

describe("pagePath", () => {
  it("keeps the path and query of the page URL", () => {
    expect(pagePath("https://example.com/pricing?plan=pro#faq")).toBe(
      "/pricing?plan=pro",
    );
  });

  it("returns an unparsable value unchanged", () => {
    expect(pagePath("not a url")).toBe("not a url");
  });
});

describe("rowLabel", () => {
  const narrated = (comment: string, durationMs: number) =>
    ({ comment, narratedRecording: { durationMs } }) as FeedbackItem;

  it("shows the note of any Feedback that has one", () => {
    expect(
      rowLabel(narrated("The total is wrong.", 102_000), DEFAULT_LABELS),
    ).toBe("The total is wrong.");
    expect(rowLabel({ comment: "Typo" } as FeedbackItem, DEFAULT_LABELS)).toBe(
      "Typo",
    );
  });

  it("names a narrated Recording without a note by its rounded duration", () => {
    expect(rowLabel(narrated("", 101_600), DEFAULT_LABELS)).toBe(
      "Recording, 1 min 42 s",
    );
    expect(rowLabel(narrated("", 45_000), DEFAULT_LABELS)).toBe(
      "Recording, 45 s",
    );
  });

  it("uses the fallback label and duration format the labels give", () => {
    expect(
      rowLabel(narrated("", 90_000), {
        narratedDuration: (seconds) => `${seconds} secondes`,
        narratedFallbackTitle: (duration) => `Enregistrement, ${duration}`,
      }),
    ).toBe("Enregistrement, 90 secondes");
  });

  it("leaves an empty comment of any other Feedback as it is", () => {
    expect(
      rowLabel(
        { comment: "", narratedRecording: null } as FeedbackItem,
        DEFAULT_LABELS,
      ),
    ).toBe("");
  });
});
