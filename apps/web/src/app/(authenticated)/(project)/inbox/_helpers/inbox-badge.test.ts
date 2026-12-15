import { describe, expect, it } from "vitest";
import { getInboxBadge } from "./inbox-badge";

describe("getInboxBadge", () => {
  it("counts a Feedback that is New and Awaiting reply once", () => {
    expect(
      getInboxBadge({
        newCount: 3,
        awaitingReplyCount: 2,
        newAndAwaitingReplyCount: 1,
      }).count,
    ).toBe(4);
  });

  it("adds New and Awaiting reply Feedback that do not overlap", () => {
    expect(
      getInboxBadge({
        newCount: 3,
        awaitingReplyCount: 2,
        newAndAwaitingReplyCount: 0,
      }).count,
    ).toBe(5);
  });

  it("gives both counts in its label", () => {
    expect(
      getInboxBadge({
        newCount: 3,
        awaitingReplyCount: 2,
        newAndAwaitingReplyCount: 1,
      }).label,
    ).toBe("3 new feedback, 2 awaiting reply");
  });

  it("counts nothing on an empty inbox", () => {
    expect(
      getInboxBadge({
        newCount: 0,
        awaitingReplyCount: 0,
        newAndAwaitingReplyCount: 0,
      }).count,
    ).toBe(0);
  });
});
