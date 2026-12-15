import { describe, expect, it } from "vitest";
import { getEmailCeilingPeriod } from "./get-email-ceiling-period";

describe("getEmailCeilingPeriod", () => {
  it("counts the free Plan over the calendar month in UTC", () => {
    expect(
      getEmailCeilingPeriod({
        subscription: null,
        now: new Date("2026-12-31T23:59:59.999Z"),
      }),
    ).toEqual({
      startedAt: new Date("2026-12-01T00:00:00.000Z"),
      resetsAt: new Date("2027-01-01T00:00:00.000Z"),
    });
  });

  it("counts a monthly Subscription over its billing period", () => {
    expect(
      getEmailCeilingPeriod({
        subscription: {
          periodStart: new Date("2026-11-14T09:30:00.000Z"),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        now: new Date("2026-12-01T12:00:00.000Z"),
      }),
    ).toEqual({
      startedAt: new Date("2026-11-14T09:30:00.000Z"),
      resetsAt: new Date("2026-12-14T09:30:00.000Z"),
    });
  });

  it("counts an annual Subscription over the current month of its billing period", () => {
    expect(
      getEmailCeilingPeriod({
        subscription: {
          periodStart: new Date("2026-03-10T08:00:00.000Z"),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        now: new Date("2026-12-01T12:00:00.000Z"),
      }),
    ).toEqual({
      startedAt: new Date("2026-11-10T08:00:00.000Z"),
      resetsAt: new Date("2026-12-10T08:00:00.000Z"),
    });
  });
});
