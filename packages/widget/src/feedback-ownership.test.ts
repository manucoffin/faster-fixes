import { describe, expect, it } from "vitest";
import { canChangeFeedback, opensPanel } from "./feedback-ownership.js";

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

describe("opensPanel", () => {
  it("opens the Reviewer's own Feedback in the panel when it is offered", () => {
    expect(opensPanel({ own: true }, true)).toBe(true);
  });

  it("opens the popover when the panel is not offered", () => {
    expect(opensPanel({ own: true }, false)).toBe(false);
  });

  it("opens the popover on another Reviewer's Feedback", () => {
    expect(opensPanel({ own: false }, true)).toBe(false);
  });

  it("opens the popover on an item from a server older than `own`", () => {
    expect(opensPanel({}, true)).toBe(false);
  });
});
