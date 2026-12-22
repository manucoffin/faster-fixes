import { describe, expect, it } from "vitest";

import {
  buildConversationTimeline,
  type ConversationActivityEntry,
  listActivityActorNames,
} from "./conversation-timeline";

const feedback = {
  createdAt: new Date("2026-12-14T09:00:00Z"),
  origin: "widget" as const,
  reviewerName: "Jane Client",
  awaitingReplySince: null,
  replyEmail: "will_email" as const,
  attachments: [],
  permissions: { removeAttachment: false },
};

function at(time: string) {
  return new Date(`2026-12-14T${time}:00Z`);
}

function comment(id: string, time: string) {
  return {
    id,
    visibility: "internal" as const,
    body: "Note.",
    editedAt: null,
    createdAt: at(time),
    author: {
      kind: "user" as const,
      name: "Alex Martin",
      image: null,
      clientName: null,
    },
    attachments: [],
    permissions: { edit: true, delete: true, removeAttachment: true },
    email: null,
    notifiedAt: null,
  };
}

function statusChange(
  id: string,
  time: string,
  actorName = "Alex Martin",
): ConversationActivityEntry {
  return {
    id,
    type: "feedback.status_changed",
    data: { previousStatus: "new", newStatus: "in_progress" },
    createdAt: at(time),
    actor: { kind: "user", name: actorName, clientName: null },
  };
}

const created: ConversationActivityEntry = {
  id: "created",
  type: "feedback.created",
  data: { origin: "widget" },
  createdAt: at("09:00"),
  actor: { kind: "reviewer", name: "Jane Client", clientName: null },
};

function shape(items: ReturnType<typeof buildConversationTimeline>) {
  return items.map((item) =>
    item.kind === "comment"
      ? item.comment.id
      : item.entries.map(({ id }) => id),
  );
}

describe("buildConversationTimeline", () => {
  it("interleaves the Comments and the Activity entries by time", () => {
    const items = buildConversationTimeline({
      feedback,
      comments: [comment("c1", "10:00"), comment("c2", "12:00")],
      activityEntries: [created, statusChange("s1", "11:00")],
    });

    expect(shape(items)).toEqual([["created"], "c1", ["s1"], "c2"]);
  });

  it("folds consecutive entries into one item", () => {
    const items = buildConversationTimeline({
      feedback,
      comments: [comment("c1", "13:00")],
      activityEntries: [
        created,
        statusChange("s1", "10:00"),
        statusChange("s2", "11:00", "Support agent"),
        statusChange("s3", "14:00"),
      ],
    });

    expect(shape(items)).toEqual([["created", "s1", "s2"], "c1", ["s3"]]);
  });

  it("places an entry before a Comment written at the same instant", () => {
    const items = buildConversationTimeline({
      feedback,
      comments: [comment("c1", "10:00")],
      activityEntries: [created, statusChange("s1", "10:00")],
    });

    expect(shape(items)).toEqual([["created", "s1"], "c1"]);
  });

  it("builds the creation of an older Feedback from the Feedback itself", () => {
    const items = buildConversationTimeline({
      feedback,
      comments: [comment("c1", "10:00")],
      activityEntries: [],
    });

    expect(items[0]).toEqual({
      kind: "activity",
      entries: [
        {
          id: "feedback-created",
          type: "feedback.created",
          data: { origin: "widget" },
          createdAt: feedback.createdAt,
          actor: { kind: "reviewer", name: "Jane Client", clientName: null },
        },
      ],
    });
  });

  it("adds no creation line when the creation entry is stored", () => {
    const items = buildConversationTimeline({
      feedback,
      comments: [],
      activityEntries: [created],
    });

    expect(shape(items)).toEqual([["created"]]);
  });
});

describe("listActivityActorNames", () => {
  it("names each Actor of a run once, in order", () => {
    expect(
      listActivityActorNames([
        statusChange("s1", "10:00"),
        statusChange("s2", "11:00", "Support agent"),
        statusChange("s3", "12:00"),
      ]),
    ).toEqual(["Alex Martin", "Support agent"]);
  });
});
