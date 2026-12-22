import { describe, expect, it } from "vitest";

import {
  describeActivityEntry,
  describeActivityRun,
} from "./activity-entry-line";
import type { ConversationActivityEntry } from "./conversation-timeline";

const createdAt = new Date("2026-12-14T10:00:00Z");

// An Actor as the tests write it: no MCP client unless one is given.
type TestActor = Omit<ConversationActivityEntry["actor"], "clientName"> & {
  clientName?: string | null;
};

function statusChange(actor: TestActor): ConversationActivityEntry {
  return {
    id: "s1",
    type: "feedback.status_changed",
    data: { previousStatus: "new", newStatus: "resolved" },
    createdAt,
    actor: { clientName: null, ...actor },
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

  it("names the MCP client a Member acted through after the Member", () => {
    expect(
      describeActivityEntry(
        statusChange({
          kind: "user",
          name: "Alex Martin",
          clientName: "Claude Code",
        }),
      ),
    ).toBe(
      "Status changed from New to Resolved by Alex Martin via Claude Code",
    );
  });

  it("names the MCP client of a deleted Comment's author", () => {
    expect(
      describeActivityEntry({
        id: "d",
        type: "feedback.comment_deleted",
        data: {
          visibility: "internal",
          author: {
            kind: "user",
            id: "user_1",
            name: "Alex Martin",
            clientName: "Claude Code",
          },
        },
        createdAt,
        actor: { kind: "user", name: "Sam Lee", clientName: null },
      }),
    ).toBe("Internal note by Alex Martin via Claude Code deleted by Sam Lee");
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
      actor: { kind: "user", name: "Sam Lee", clientName: null },
    });

    expect(describeActivityEntry(deletion("reviewer", "Jane Client"))).toBe(
      "Reply by Jane Client deleted by Sam Lee",
    );
    expect(describeActivityEntry(deletion("internal", "Sam Lee"))).toBe(
      "Internal note deleted by Sam Lee",
    );
  });

  it("says who marked a Reply as needing no answer", () => {
    const dismissal = (actor: TestActor): ConversationActivityEntry => ({
      id: "n",
      type: "feedback.reply_not_needed",
      data: {},
      createdAt,
      actor: { clientName: null, ...actor },
    });

    expect(
      describeActivityEntry(dismissal({ kind: "user", name: "Sam Lee" })),
    ).toBe("Marked as no reply needed by Sam Lee");
    expect(
      describeActivityEntry(dismissal({ kind: "api", name: "Support agent" })),
    ).toBe("Marked as no reply needed via API · Support agent");
  });

  it("names the previous and new assignee", () => {
    const assigneeChange = (
      previousAssignee: { memberId: string | null; name: string } | null,
      newAssignee: { memberId: string | null; name: string } | null,
    ): ConversationActivityEntry => ({
      id: "a",
      type: "feedback.assignee_changed",
      data: { previousAssignee, newAssignee },
      createdAt,
      actor: { kind: "user", name: "Sam Lee", clientName: null },
    });
    const alex = { memberId: "member_2", name: "Alex Martin" };
    const robin = { memberId: null, name: "Deleted user" };

    expect(describeActivityEntry(assigneeChange(null, alex))).toBe(
      "Assigned to Alex Martin by Sam Lee",
    );
    expect(describeActivityEntry(assigneeChange(alex, robin))).toBe(
      "Reassigned from Alex Martin to Deleted user by Sam Lee",
    );
    expect(describeActivityEntry(assigneeChange(alex, null))).toBe(
      "Unassigned Alex Martin by Sam Lee",
    );
  });

  it("says how the Priority changed, by its words", () => {
    const priorityChange = (
      previousPriority: "urgent" | "high" | "medium" | "low" | null,
      newPriority: "urgent" | "high" | "medium" | "low" | null,
    ): ConversationActivityEntry => ({
      id: "p",
      type: "feedback.priority_changed",
      data: { previousPriority, newPriority },
      createdAt,
      actor: { kind: "user", name: "Sam Lee", clientName: null },
    });

    expect(describeActivityEntry(priorityChange(null, "high"))).toBe(
      "Priority set to High by Sam Lee",
    );
    expect(describeActivityEntry(priorityChange("high", "low"))).toBe(
      "Priority changed from High to Low by Sam Lee",
    );
    expect(describeActivityEntry(priorityChange("urgent", null))).toBe(
      "Priority removed by Sam Lee",
    );
  });

  it("says how the due date changed, as a calendar date", () => {
    const dueDateChange = (
      previousDueDate: string | null,
      newDueDate: string | null,
    ): ConversationActivityEntry => ({
      id: "d",
      type: "feedback.due_date_changed",
      data: { previousDueDate, newDueDate },
      createdAt,
      actor: { kind: "user", name: "Sam Lee", clientName: null },
    });

    expect(describeActivityEntry(dueDateChange(null, "2026-12-16"))).toBe(
      "Due date set to Dec 16, 2026 by Sam Lee",
    );
    expect(
      describeActivityEntry(dueDateChange("2026-12-16", "2027-01-08")),
    ).toBe("Due date changed from Dec 16, 2026 to Jan 8, 2027 by Sam Lee");
    expect(describeActivityEntry(dueDateChange("2026-12-16", null))).toBe(
      "Due date removed by Sam Lee",
    );
  });

  it("says which Labels were added and removed, by the names they had then", () => {
    const bug = { id: "label_bug", name: "Bug" };
    const checkout = { id: "label_checkout", name: "Checkout" };
    const copy = { id: "label_copy", name: "Copy" };
    const labelsChange = (
      added: { id: string; name: string }[],
      removed: { id: string; name: string }[],
    ): ConversationActivityEntry => ({
      id: "l",
      type: "feedback.labels_changed",
      data: { added, removed },
      createdAt,
      actor: { kind: "user", name: "Sam Lee", clientName: null },
    });

    expect(describeActivityEntry(labelsChange([bug, checkout], []))).toBe(
      "Labels added: Bug, Checkout by Sam Lee",
    );
    expect(describeActivityEntry(labelsChange([], [copy]))).toBe(
      "Labels removed: Copy by Sam Lee",
    );
    expect(describeActivityEntry(labelsChange([bug], [copy]))).toBe(
      "Labels added: Bug; Labels removed: Copy by Sam Lee",
    );
  });

  it("says the Description was edited, never what it says", () => {
    expect(
      describeActivityEntry({
        id: "e",
        type: "feedback.description_edited",
        data: {},
        createdAt,
        actor: { kind: "reviewer", name: "Jane Client", clientName: null },
      }),
    ).toBe("Description edited by Jane Client");
  });

  it.each([
    ["github", "#12", "GitHub issue #12"],
    ["linear", "ENG-4", "Linear issue ENG-4"],
    ["jira", "PAY-7", "Jira issue PAY-7"],
    ["trello", "aBc123", "Trello card"],
  ] as const)(
    "names the %s Issue an Issue link points to",
    (tracker, key, named) => {
      const issue = { key, url: "https://tracker.test/issue" };
      expect(
        describeActivityEntry({
          id: "i",
          type: "feedback.issue_link_created",
          data: { tracker, issue },
          createdAt,
          actor: { kind: "system", name: "Faster Fixes", clientName: null },
        }),
      ).toBe(`${named} created by Faster Fixes`);
      expect(
        describeActivityEntry({
          id: "r",
          type: "feedback.issue_link_removed",
          data: { tracker, issue },
          createdAt,
          actor: { kind: "tracker", name: "Linear", clientName: null },
        }),
      ).toBe(`${named} removed by Linear`);
    },
  );

  it("says who removed the Recording", () => {
    expect(
      describeActivityEntry({
        id: "x",
        type: "feedback.recording_removed",
        data: {},
        createdAt,
        actor: { kind: "user", name: "Sam Lee", clientName: null },
      }),
    ).toBe("Recording removed by Sam Lee");
  });

  it("names the Attachment removed, where it was and who removed it", () => {
    const removed = (
      parent: "feedback" | "comment",
      actor: TestActor,
    ): ConversationActivityEntry => ({
      id: "x",
      type: "feedback.attachment_removed",
      data: { filename: "brief.pdf", parent },
      createdAt,
      actor: { clientName: null, ...actor },
    });

    expect(
      describeActivityEntry(
        removed("feedback", { kind: "user", name: "Sam Lee" }),
      ),
    ).toBe("brief.pdf removed from the Feedback by Sam Lee");
    expect(
      describeActivityEntry(
        removed("comment", { kind: "api", name: "Release bot" }),
      ),
    ).toBe("brief.pdf removed from a comment via API · Release bot");
  });

  it("says where a Feedback came from", () => {
    const created = (
      origin: "widget" | "video" | "import" | "api",
      actor: TestActor,
    ): ConversationActivityEntry => ({
      id: "c",
      type: "feedback.created",
      data: { origin },
      createdAt,
      actor: { clientName: null, ...actor },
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
    expect(
      describeActivityEntry(
        created("api", { kind: "api", name: "Support desk" }),
      ),
    ).toBe("Created through the API · Support desk");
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

  it("tells a Member's changes by hand from those through an MCP client", () => {
    expect(
      describeActivityRun([
        statusChange({ kind: "user", name: "Alex Martin" }),
        statusChange({
          kind: "user",
          name: "Alex Martin",
          clientName: "Claude Code",
        }),
        statusChange({
          kind: "user",
          name: "Alex Martin",
          clientName: "Claude Code",
        }),
      ]),
    ).toBe("3 changes by Alex Martin, Alex Martin via Claude Code");
  });
});
