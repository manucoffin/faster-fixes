import { describe, expect, it } from "vitest";
import { canChangeFeedback } from "./feedback-ownership.js";

describe("canChangeFeedback", () => {
  it("offers Edit and Delete on the Reviewer's own Feedback", () => {
    expect(canChangeFeedback({ own: true })).toBe(true);
  });

  it("offers neither on another Reviewer's Feedback", () => {
    expect(canChangeFeedback({ own: false })).toBe(false);
  });

  it("keeps both on an item from a server older than `own`", () => {
    expect(canChangeFeedback({})).toBe(true);
  });
});
