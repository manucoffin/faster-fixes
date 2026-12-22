import { describe, expect, it } from "vitest";

import { getApiV1DeprecationMoment } from "./get-api-v1-deprecation-moment";

const deprecation = {
  deprecatedAt: new Date("2027-01-12T00:00:00.000Z"),
  sunsetAt: new Date("2028-01-12T00:00:00.000Z"),
};

describe("getApiV1DeprecationMoment", () => {
  it.each([
    ["2027-01-11T23:59:59.000Z", null],
    ["2027-01-12T00:00:00.000Z", "deprecation"],
    ["2027-07-11T23:59:59.000Z", "deprecation"],
    ["2027-07-12T00:00:00.000Z", "six_months"],
    ["2027-10-12T00:00:00.000Z", "three_months"],
    ["2027-12-12T00:00:00.000Z", "one_month"],
    ["2028-01-04T23:59:59.000Z", "one_month"],
    ["2028-01-05T00:00:00.000Z", "one_week"],
    ["2028-01-11T23:59:59.000Z", "one_week"],
    ["2028-01-12T00:00:00.000Z", null],
  ])("at %s is %s", (now, moment) => {
    expect(getApiV1DeprecationMoment(deprecation, new Date(now))).toBe(moment);
  });

  it("counts back from a postponed Sunset", () => {
    const postponed = {
      ...deprecation,
      sunsetAt: new Date("2028-04-12T00:00:00.000Z"),
    };

    expect(
      getApiV1DeprecationMoment(
        postponed,
        new Date("2028-01-12T00:00:00.000Z"),
      ),
    ).toBe("three_months");
  });
});
