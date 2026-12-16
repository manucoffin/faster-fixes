import { describe, expect, it } from "vitest";
import { describeCardDueDate, splitCardLabels } from "./board-card-triage";

const today = "2026-12-16";

function dueOn(dueDate: string | null, status = "new") {
  return { dueDate, status };
}

describe("describeCardDueDate", () => {
  it("says nothing without a due date", () => {
    expect(describeCardDueDate(dueOn(null), today)).toBeNull();
  });

  it("reads today and tomorrow in words", () => {
    expect(describeCardDueDate(dueOn("2026-12-16"), today)).toEqual({
      text: "Due today",
      isOverdue: false,
    });
    expect(describeCardDueDate(dueOn("2026-12-17"), today)).toEqual({
      text: "Due tomorrow",
      isOverdue: false,
    });
  });

  it("reads tomorrow across the end of a year", () => {
    expect(describeCardDueDate(dueOn("2027-01-01"), "2026-12-31")?.text).toBe(
      "Due tomorrow",
    );
  });

  it("gives the month and day of a later date in the same year", () => {
    expect(describeCardDueDate(dueOn("2026-12-28"), today)?.text).toBe(
      "Due Dec 28",
    );
  });

  it("adds the year when the date is in another one", () => {
    expect(describeCardDueDate(dueOn("2027-01-04"), today)?.text).toBe(
      "Due Jan 4, 2027",
    );
  });

  it("marks a date before today as overdue", () => {
    expect(describeCardDueDate(dueOn("2026-12-11"), today)).toEqual({
      text: "Overdue since Dec 11",
      isOverdue: true,
    });
    expect(describeCardDueDate(dueOn("2025-11-30"), today)?.text).toBe(
      "Overdue since Nov 30, 2025",
    );
  });

  it("does not mark a resolved Feedback as overdue", () => {
    expect(describeCardDueDate(dueOn("2026-12-11", "resolved"), today)).toEqual(
      { text: "Due Dec 11", isOverdue: false },
    );
  });

  it("marks an In progress Feedback as overdue", () => {
    expect(
      describeCardDueDate(dueOn("2026-12-15", "in_progress"), today)?.isOverdue,
    ).toBe(true);
  });
});

describe("splitCardLabels", () => {
  it("shows every Label up to four", () => {
    expect(splitCardLabels(["a", "b", "c", "d"])).toEqual({
      shown: ["a", "b", "c", "d"],
      hidden: [],
    });
  });

  it("keeps the others for the +N", () => {
    expect(splitCardLabels(["a", "b", "c", "d", "e", "f"])).toEqual({
      shown: ["a", "b", "c", "d"],
      hidden: ["e", "f"],
    });
  });

  it("shows nothing without Labels", () => {
    expect(splitCardLabels([])).toEqual({ shown: [], hidden: [] });
  });
});
