import { describe, expect, it } from "vitest";

import {
  FEEDBACK_PRIORITIES,
  getFeedbackPriorityLabel,
  readStoredPriority,
  toStoredPriority,
} from "./feedback-priority";

describe("Priority", () => {
  it("stores a more urgent Priority as a larger number, so a descending sort puts it first", () => {
    const stored = FEEDBACK_PRIORITIES.map(toStoredPriority);

    expect(stored).toEqual([4, 3, 2, 1]);
  });

  it("reads back every Priority it stores", () => {
    for (const priority of FEEDBACK_PRIORITIES) {
      expect(readStoredPriority(toStoredPriority(priority))).toBe(priority);
    }
  });

  it("stores and reads no Priority as null", () => {
    expect(toStoredPriority(null)).toBeNull();
    expect(readStoredPriority(null)).toBeNull();
  });

  it("reads a number it never stores as no Priority", () => {
    expect(readStoredPriority(7)).toBeNull();
  });

  it("names each Priority for the dashboard", () => {
    expect(FEEDBACK_PRIORITIES.map(getFeedbackPriorityLabel)).toEqual([
      "Urgent",
      "High",
      "Medium",
      "Low",
    ]);
  });
});
