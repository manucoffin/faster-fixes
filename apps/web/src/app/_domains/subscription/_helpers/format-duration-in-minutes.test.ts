import { describe, expect, it } from "vitest";
import { formatDurationInMinutes } from "./format-duration-in-minutes";

describe("formatDurationInMinutes", () => {
  it.each([
    { seconds: 60, expected: "1 minute" },
    { seconds: 180, expected: "3 minutes" },
    { seconds: 300, expected: "5 minutes" },
  ])("writes $seconds seconds as $expected", ({ seconds, expected }) => {
    expect(formatDurationInMinutes(seconds)).toBe(expected);
  });
});
