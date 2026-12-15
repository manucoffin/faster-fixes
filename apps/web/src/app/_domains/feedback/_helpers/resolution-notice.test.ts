import { describe, expect, it } from "vitest";

import {
  becomesResolved,
  toResolutionNoticeOnStatusChange,
} from "./resolution-notice";

describe("toResolutionNoticeOnStatusChange", () => {
  it.each([
    ["new", "resolved", { resolutionNoticePending: true }],
    ["in_progress", "resolved", { resolutionNoticePending: true }],
    ["archived", "resolved", { resolutionNoticePending: true }],
    ["resolved", "new", { resolutionNoticePending: false }],
    ["resolved", "in_progress", { resolutionNoticePending: false }],
    ["resolved", "archived", { resolutionNoticePending: false }],
    ["resolved", "resolved", {}],
    ["new", "in_progress", {}],
    ["in_progress", "archived", {}],
  ] as const)("from %s to %s", (previous, status, expected) => {
    expect(toResolutionNoticeOnStatusChange(previous, status)).toEqual(
      expected,
    );
    expect(becomesResolved(previous, status)).toBe(
      "resolutionNoticePending" in expected && expected.resolutionNoticePending,
    );
  });

  it("leaves the mark unset on a resolution that is not announced", () => {
    expect(toResolutionNoticeOnStatusChange("new", "resolved", false)).toEqual({
      resolutionNoticePending: false,
    });
    expect(toResolutionNoticeOnStatusChange("resolved", "new", false)).toEqual({
      resolutionNoticePending: false,
    });
  });
});
