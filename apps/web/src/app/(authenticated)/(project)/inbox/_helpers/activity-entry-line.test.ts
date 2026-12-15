import { describe, expect, it } from "vitest";

import {
  describeActivityEntry,
  describeActivityRun,
} from "./activity-entry-line";
import type { ConversationActivityEntry } from "./conversation-timeline";

const createdAt = new Date("2026-12-14T10:00:00Z");

function statusChange(
  actor: ConversationActivityEntry["actor"],
): ConversationActivityEntry {
  return {
    id: "s1",
    type: "feedback.status_changed",
    data: { previousStatus: "new", newStatus: "resolved" },
    createdAt,
    actor,
  };
}

describe("describeActivityEntry", () => {
  it("names the previous and new Status and the Member who changed it", () => {
    expect(
      describeActivityEntry(
        statusChange({ kind: "user", name: "Alex Martin" }),
      ),
    ).toBe("Status changed from New to Resolved by Alex Martin");
  });

  it("names a change through an API token by the token's name", () => {
    expect(
      describeActivityEntry(statusChange({ kind: "api", name: "CI bot" })),
    ).toBe("Status changed from New to Resolved via API · CI bot");
  });

  it("names the Tracker of a sync", () => {
    expect(
      describeActivityEntry(statusChange({ kind: "tracker", name: "Linear" })),
    ).toBe("Status changed from New to Resolved by Linear");
  });

  it("names the kind and author of a deleted Comment, and who deleted it", () => {
    const deletion = (
      visibility: "internal" | "reviewer",
      authorName: string,
    ): ConversationActivityEntry => ({
      id: "d",
      type: "feedback.comment_deleted",
      data: {
        visibility,
        author: { kind: "reviewer", id: null, name: authorName },
      },
      createdAt,
      actor: { kind: "user", name: "Sam Lee" },
    });

    expect(describeActivityEntry(deletion("reviewer", "Jane Client"))).toBe(
      "Reply by Jane Client deleted by Sam Lee",
    );
    expect(describeActivityEntry(deletion("internal", "Sam Lee"))).toBe(
      "Internal note deleted by Sam Lee",
    );
  });

  it("says who marked a Reply as needing no answer", () => {
    const dismissal = (
      actor: ConversationActivityEntry["actor"],
    ): ConversationActivityEntry => ({
      id: "n",
      type: "feedback.reply_not_needed",
      data: {},
      createdAt,
      actor,
    });

    expect(
      describeActivityEntry(dismissal({ kind: "user", name: "Sam Lee" })),
    ).toBe("Marked as no reply needed by Sam Lee");
    expect(
      describeActivityEntry(dismissal({ kind: "api", name: "Support agent" })),
    ).toBe("Marked as no reply needed via API · Support agent");
  });

  it("says where a Feedback came from", () => {
    const created = (
      origin: "widget" | "video" | "import",
      actor: ConversationActivityEntry["actor"],
    ): ConversationActivityEntry => ({
      id: "c",
      type: "feedback.created",
      data: { origin },
      createdAt,
      actor,
    });
    const reviewer = { kind: "reviewer" as const, name: "Jane Client" };

    expect(describeActivityEntry(created("widget", reviewer))).toBe(
      "Sent from the Widget by Jane Client",
    );
    expect(describeActivityEntry(created("video", reviewer))).toBe(
      "Left on the Video by Jane Client",
    );
    expect(
      describeActivityEntry(
        created("import", { kind: "api", name: "Migration script" }),
      ),
    ).toBe("Imported via API · Migration script");
  });
});

describe("describeActivityRun", () => {
  it("counts the changes and names their Actors once each", () => {
    expect(
      describeActivityRun([
        statusChange({ kind: "user", name: "Alex Martin" }),
        statusChange({ kind: "api", name: "Support agent" }),
        statusChange({ kind: "user", name: "Alex Martin" }),
      ]),
    ).toBe("3 changes by Alex Martin, Support agent");
  });
});
