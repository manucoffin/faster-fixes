import { describe, expect, it } from "vitest";

import {
  FeedbackDueDateSchema,
  formatDueDate,
  isFeedbackOverdue,
  readStoredDueDate,
  toLocalCalendarDay,
  toLocalMidnight,
  toStoredDueDate,
} from "./feedback-due-date";

describe("due date", () => {
  it("accepts a calendar date as YYYY-MM-DD", () => {
    expect(FeedbackDueDateSchema.safeParse("2026-12-16").success).toBe(true);
    expect(FeedbackDueDateSchema.safeParse("2028-02-29").success).toBe(true);
  });

  it("refuses an impossible date, a date with a time, and another format", () => {
    for (const value of [
      "2026-02-30",
      "2027-02-29",
      "2026-13-01",
      "2026-12-16T00:00:00Z",
      "2026-12-16 10:00",
      "16/12/2026",
      "2026-1-5",
    ]) {
      expect(FeedbackDueDateSchema.safeParse(value).success).toBe(false);
    }
  });

  it("reads back every date it stores, whatever the time zone", () => {
    for (const day of ["2026-01-01", "2026-12-16", "2026-12-31"]) {
      expect(readStoredDueDate(toStoredDueDate(day))).toBe(day);
    }
  });

  it("stores and reads no due date as null", () => {
    expect(toStoredDueDate(null)).toBeNull();
    expect(readStoredDueDate(null)).toBeNull();
  });

  it("gives the calendar day of the person looking", () => {
    expect(toLocalCalendarDay(new Date(2026, 11, 16, 23, 59))).toBe(
      "2026-12-16",
    );
    expect(toLocalCalendarDay(new Date(2026, 0, 5, 0, 0))).toBe("2026-01-05");
  });

  it("turns a calendar day into local midnight and back, unchanged", () => {
    for (const day of ["2026-01-01", "2026-03-29", "2026-12-16"]) {
      const midnight = toLocalMidnight(day) ?? new Date(Number.NaN);
      expect(toLocalCalendarDay(midnight)).toBe(day);
    }
    expect(toLocalMidnight("2026-02-30")).toBeUndefined();
  });

  it("writes a due date in words", () => {
    expect(formatDueDate("2026-12-16")).toBe("Dec 16, 2026");
    expect(formatDueDate("2027-01-05")).toBe("Jan 5, 2027");
  });
});

describe("isFeedbackOverdue", () => {
  const today = "2026-12-16";

  it("is overdue once the due date is before today", () => {
    expect(
      isFeedbackOverdue({ dueDate: "2026-12-15", status: "new" }, today),
    ).toBe(true);
    expect(
      isFeedbackOverdue(
        { dueDate: "2025-12-31", status: "in_progress" },
        today,
      ),
    ).toBe(true);
  });

  it("is not overdue on the due date itself, nor before it", () => {
    expect(
      isFeedbackOverdue({ dueDate: "2026-12-16", status: "new" }, today),
    ).toBe(false);
    expect(
      isFeedbackOverdue({ dueDate: "2026-12-17", status: "new" }, today),
    ).toBe(false);
  });

  it("is never overdue when resolved or Archived, or without a due date", () => {
    expect(
      isFeedbackOverdue({ dueDate: "2026-12-01", status: "resolved" }, today),
    ).toBe(false);
    expect(
      isFeedbackOverdue({ dueDate: "2026-12-01", status: "archived" }, today),
    ).toBe(false);
    expect(isFeedbackOverdue({ dueDate: null, status: "new" }, today)).toBe(
      false,
    );
  });
});
