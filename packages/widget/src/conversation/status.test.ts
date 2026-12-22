import { DEFAULT_LABELS } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { describeStatus } from "./status.js";

describe("describeStatus", () => {
  it.each([
    ["new", "New", "#ef4444"],
    ["in_progress", "In Progress", "#f59e0b"],
    ["resolved", "Resolved", "#22c55e"],
    ["closed", "Archived", "#6b7280"],
  ])("names %s with the Feedback page's word", (status, word, color) => {
    expect(describeStatus(status, DEFAULT_LABELS)).toEqual({ color, word });
  });

  it("reads a Status this build does not know as New", () => {
    expect(describeStatus("escalated", DEFAULT_LABELS)).toEqual({
      color: "#ef4444",
      word: "New",
    });
  });

  it("uses an overridden word", () => {
    expect(
      describeStatus("resolved", {
        ...DEFAULT_LABELS,
        statusResolved: "Résolu",
      }).word,
    ).toBe("Résolu");
  });
});
