import { describe, expect, it } from "vitest";
import {
  getAwaitingReplySummary,
  getBoardSummary,
  getWaitingDays,
  isWaitingTooLong,
} from "./board-summary";

const now = new Date("2026-09-27T12:00:00Z");

function daysAgo(days: number) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

describe("getWaitingDays", () => {
  it("counts calendar days since creation", () => {
    expect(getWaitingDays(daysAgo(5), now)).toBe(5);
  });

  it("never returns a negative count for a future date", () => {
    expect(getWaitingDays(daysAgo(-2), now)).toBe(0);
  });
});

describe("isWaitingTooLong", () => {
  it("flags a New Feedback older than the threshold", () => {
    expect(
      isWaitingTooLong(
        { status: "new", createdAt: daysAgo(3), assignee: null },
        now,
      ),
    ).toBe(true);
  });

  it("does not flag a recent New Feedback", () => {
    expect(
      isWaitingTooLong(
        { status: "new", createdAt: daysAgo(2), assignee: null },
        now,
      ),
    ).toBe(false);
  });

  it("does not flag an old Feedback that has left New", () => {
    expect(
      isWaitingTooLong(
        { status: "in_progress", createdAt: daysAgo(30), assignee: null },
        now,
      ),
    ).toBe(false);
  });
});

describe("getBoardSummary", () => {
  it("counts each board status and the New items without an assignee", () => {
    const summary = getBoardSummary(
      [
        { status: "new", createdAt: daysAgo(1), assignee: null },
        { status: "new", createdAt: daysAgo(6), assignee: { id: "m1" } },
        { status: "in_progress", createdAt: daysAgo(2), assignee: null },
        { status: "resolved", createdAt: daysAgo(10), assignee: null },
      ],
      now,
    );

    expect(summary).toEqual({
      total: 4,
      newCount: 2,
      inProgressCount: 1,
      resolvedCount: 1,
      resolvedPercent: 25,
      unassignedNewCount: 1,
      oldestNewWaitingDays: 6,
    });
  });

  it("ignores Archived Feedback", () => {
    const summary = getBoardSummary(
      [
        { status: "archived", createdAt: daysAgo(40), assignee: null },
        { status: "resolved", createdAt: daysAgo(1), assignee: null },
      ],
      now,
    );

    expect(summary.total).toBe(1);
    expect(summary.resolvedPercent).toBe(100);
  });

  it("returns zeros for an empty board", () => {
    expect(getBoardSummary([], now)).toEqual({
      total: 0,
      newCount: 0,
      inProgressCount: 0,
      resolvedCount: 0,
      resolvedPercent: 0,
      unassignedNewCount: 0,
      oldestNewWaitingDays: 0,
    });
  });
});

describe("getAwaitingReplySummary", () => {
  it("counts the Awaiting reply Feedback of the board and finds the longest wait", () => {
    expect(
      getAwaitingReplySummary([
        { status: "new", awaitingReplySince: daysAgo(1) },
        { status: "resolved", awaitingReplySince: daysAgo(4) },
        { status: "in_progress", awaitingReplySince: null },
      ]),
    ).toEqual({ count: 2, oldestSince: daysAgo(4) });
  });

  it("leaves Archived Feedback to the Archive tab", () => {
    expect(
      getAwaitingReplySummary([
        { status: "archived", awaitingReplySince: daysAgo(9) },
        { status: "new", awaitingReplySince: daysAgo(1) },
      ]),
    ).toEqual({ count: 1, oldestSince: daysAgo(1) });
  });

  it("has no wait when nothing is Awaiting reply", () => {
    expect(
      getAwaitingReplySummary([{ status: "new", awaitingReplySince: null }]),
    ).toEqual({ count: 0, oldestSince: null });
  });
});
