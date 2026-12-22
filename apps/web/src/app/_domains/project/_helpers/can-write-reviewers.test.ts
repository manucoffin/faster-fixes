import { describe, expect, it } from "vitest";
import { canWriteReviewers } from "./can-write-reviewers";

describe("canWriteReviewers", () => {
  it.each([
    ["owner", true],
    ["admin", true],
    ["member", false],
    [undefined, false],
  ])("answers %s with %s, as the Reviewer services do", (role, expected) => {
    expect(canWriteReviewers(role)).toBe(expected);
  });
});
