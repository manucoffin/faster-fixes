import { describe, expect, it } from "vitest";
import { getNarratedRecordingMonth } from "./get-narrated-recording-month";

const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");

describe("getNarratedRecordingMonth", () => {
  it.each([
    {
      case: "a monthly Subscription",
      periodStart: "2026-11-14T09:30:00.000Z",
      now: "2026-11-30T12:00:00.000Z",
      startedAt: "2026-11-14T09:30:00.000Z",
      startsAgainAt: "2026-12-14T09:30:00.000Z",
    },
    {
      case: "an annual Subscription in its first month",
      periodStart: "2026-03-10T08:00:00.000Z",
      now: "2026-03-25T08:00:00.000Z",
      startedAt: "2026-03-10T08:00:00.000Z",
      startsAgainAt: "2026-04-10T08:00:00.000Z",
    },
    {
      case: "an annual Subscription in a middle month",
      periodStart: "2026-03-10T08:00:00.000Z",
      now: "2026-08-09T23:59:59.999Z",
      startedAt: "2026-07-10T08:00:00.000Z",
      startsAgainAt: "2026-08-10T08:00:00.000Z",
    },
    {
      case: "an annual Subscription in its last month",
      periodStart: "2026-03-10T08:00:00.000Z",
      now: "2027-03-01T00:00:00.000Z",
      startedAt: "2027-02-10T08:00:00.000Z",
      startsAgainAt: "2027-03-10T08:00:00.000Z",
    },
    {
      case: "a period start on the 31st, in February",
      periodStart: "2026-01-31T10:00:00.000Z",
      now: "2026-03-01T00:00:00.000Z",
      startedAt: "2026-02-28T10:00:00.000Z",
      startsAgainAt: "2026-03-31T10:00:00.000Z",
    },
    {
      case: "a period start on the 31st, back to a 31-day month after February",
      periodStart: "2026-01-31T10:00:00.000Z",
      now: "2026-04-01T00:00:00.000Z",
      startedAt: "2026-03-31T10:00:00.000Z",
      startsAgainAt: "2026-04-30T10:00:00.000Z",
    },
    {
      case: "a period start on the 31st, through a 30-day month",
      periodStart: "2026-01-31T10:00:00.000Z",
      now: "2026-05-15T00:00:00.000Z",
      startedAt: "2026-04-30T10:00:00.000Z",
      startsAgainAt: "2026-05-31T10:00:00.000Z",
    },
    {
      case: "a period start on the 30th, in February",
      periodStart: "2026-01-30T10:00:00.000Z",
      now: "2026-02-28T12:00:00.000Z",
      startedAt: "2026-02-28T10:00:00.000Z",
      startsAgainAt: "2026-03-30T10:00:00.000Z",
    },
    {
      case: "a period start on the 29th, in February of a common year",
      periodStart: "2026-01-29T10:00:00.000Z",
      now: "2026-03-01T00:00:00.000Z",
      startedAt: "2026-02-28T10:00:00.000Z",
      startsAgainAt: "2026-03-29T10:00:00.000Z",
    },
    {
      case: "a period start on the 29th, in February of a leap year",
      periodStart: "2028-01-29T10:00:00.000Z",
      now: "2028-03-01T00:00:00.000Z",
      startedAt: "2028-02-29T10:00:00.000Z",
      startsAgainAt: "2028-03-29T10:00:00.000Z",
    },
    {
      case: "the instant exactly on a boundary, which starts the new month",
      periodStart: "2026-03-10T08:00:00.000Z",
      now: "2026-05-10T08:00:00.000Z",
      startedAt: "2026-05-10T08:00:00.000Z",
      startsAgainAt: "2026-06-10T08:00:00.000Z",
    },
    {
      case: "the instant just before a boundary, still in the month before",
      periodStart: "2026-03-10T08:00:00.000Z",
      now: "2026-05-10T07:59:59.999Z",
      startedAt: "2026-04-10T08:00:00.000Z",
      startsAgainAt: "2026-05-10T08:00:00.000Z",
    },
    {
      case: "a new period start after an upgrade mid-month",
      // The annual period started 2026-03-10; the upgrade on 2026-06-20 starts a new one.
      periodStart: "2026-06-20T15:00:00.000Z",
      now: "2026-06-25T00:00:00.000Z",
      startedAt: "2026-06-20T15:00:00.000Z",
      startsAgainAt: "2026-07-20T15:00:00.000Z",
    },
    {
      case: "a clock behind the period start",
      periodStart: "2026-06-20T15:00:00.000Z",
      now: "2026-06-20T14:00:00.000Z",
      startedAt: "2026-06-20T15:00:00.000Z",
      startsAgainAt: "2026-07-20T15:00:00.000Z",
    },
  ])("$case", ({ periodStart, now, startedAt, startsAgainAt }) => {
    expect(
      getNarratedRecordingMonth({
        periodStart: new Date(periodStart),
        createdAt: CREATED_AT,
        now: new Date(now),
      }),
    ).toEqual({
      startedAt: new Date(startedAt),
      startsAgainAt: new Date(startsAgainAt),
    });
  });

  it("anchors a Subscription with no period start on its creation", () => {
    expect(
      getNarratedRecordingMonth({
        periodStart: null,
        createdAt: new Date("2026-01-31T10:00:00.000Z"),
        now: new Date("2026-02-28T11:00:00.000Z"),
      }),
    ).toEqual({
      startedAt: new Date("2026-02-28T10:00:00.000Z"),
      startsAgainAt: new Date("2026-03-31T10:00:00.000Z"),
    });
  });
});
