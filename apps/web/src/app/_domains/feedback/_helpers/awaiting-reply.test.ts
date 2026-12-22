import { describe, expect, it } from "vitest";

import { toAwaitingReplyOnStatusChange } from "./awaiting-reply";

const at = new Date("2026-12-15T10:00:00Z");
const ended = { awaitingReplySince: null, replyAnsweredAt: at };

describe("toAwaitingReplyOnStatusChange", () => {
  it.each([
    ["new", "resolved"],
    ["in_progress", "resolved"],
    ["new", "archived"],
    ["resolved", "archived"],
  ] as const)("ends the state from %s to %s", (previous, status) => {
    expect(toAwaitingReplyOnStatusChange(previous, status, at)).toEqual(ended);
  });

  it.each([
    ["resolved", "new"],
    ["archived", "new"],
    ["archived", "in_progress"],
    ["new", "in_progress"],
  ] as const)("leaves the state alone from %s to %s", (previous, status) => {
    expect(toAwaitingReplyOnStatusChange(previous, status, at)).toEqual({});
  });

  it.each(["resolved", "archived"] as const)(
    "leaves the state alone when %s is re-set to itself",
    (status) => {
      expect(toAwaitingReplyOnStatusChange(status, status, at)).toEqual({});
    },
  );
});
