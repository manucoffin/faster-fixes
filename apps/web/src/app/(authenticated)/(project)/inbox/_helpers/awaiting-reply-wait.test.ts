import { describe, expect, it } from "vitest";
import { formatAwaitingReplyWait } from "./awaiting-reply-wait";

const now = new Date("2026-12-15T12:00:00Z");

function minutesAgo(minutes: number) {
  return new Date(now.getTime() - minutes * 60_000);
}

describe("formatAwaitingReplyWait", () => {
  it("says minutes under an hour", () => {
    expect(formatAwaitingReplyWait(minutesAgo(45), now)).toBe("45m");
  });

  it("never says less than a minute", () => {
    expect(formatAwaitingReplyWait(now, now)).toBe("1m");
  });

  it("says whole hours under a day", () => {
    expect(formatAwaitingReplyWait(minutesAgo(20 * 60 + 59), now)).toBe("20h");
  });

  it("says whole days from a day on", () => {
    expect(formatAwaitingReplyWait(minutesAgo(24 * 60), now)).toBe("1d");
    expect(formatAwaitingReplyWait(minutesAgo(3 * 24 * 60 + 600), now)).toBe(
      "3d",
    );
  });
});
