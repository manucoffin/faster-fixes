import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { getFeedbackConversation } from "./get-feedback-conversation";

type FakeDb = NonNullable<Parameters<typeof getFeedbackConversation>[1]>;

const FEEDBACK_CREATED_AT = new Date("2026-12-14T09:00:00Z");

const storedFeedback = {
  createdAt: FEEDBACK_CREATED_AT,
  origin: "widget",
  awaitingReplySince: null as Date | null,
  reviewer: { name: "Jane Client" },
  project: { organizationId: "org_1" },
};

const storedNote = {
  id: "comment_1",
  visibility: "internal",
  body: "Reproduced on Safari.",
  editedAt: null,
  createdAt: new Date("2026-12-14T10:00:00Z"),
  authorKind: "user",
  authorUserId: "user_1",
  authorName: "Alex Martin",
  authorUser: {
    name: "Alex Martin",
    image: "avatars/alex.png",
    members: [{ id: "member_1" }],
  },
};

const storedStatusChange = {
  id: "entry_1",
  type: "feedback.status_changed",
  data: { previousStatus: "new", newStatus: "in_progress" },
  createdAt: new Date("2026-12-14T11:00:00Z"),
  actorKind: "api",
  actorName: "CI bot",
  actorUser: null,
  actorReviewer: null,
  actorToken: { name: "CI bot" },
};

function fakeDb({
  feedback = storedFeedback as typeof storedFeedback | null,
  membership = { role: "member" } as { role: string } | null,
  comments = [storedNote] as unknown[],
  activityEntries = [storedStatusChange] as unknown[],
} = {}) {
  return {
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    comment: { findMany: vi.fn().mockResolvedValue(comments) },
    activityEntry: { findMany: vi.fn().mockResolvedValue(activityEntries) },
  } as unknown as FakeDb & {
    comment: { findMany: ReturnType<typeof vi.fn> };
    activityEntry: { findMany: ReturnType<typeof vi.fn> };
  };
}

const input = { feedbackId: "feedback_1", userId: "user_1" };

describe("getFeedbackConversation", () => {
  it("returns the Comments and the Activity entries oldest first, with the Feedback's creation", async () => {
    const db = fakeDb();

    await expect(getFeedbackConversation(input, db)).resolves.toEqual({
      feedback: {
        createdAt: FEEDBACK_CREATED_AT,
        origin: "widget",
        reviewerName: "Jane Client",
        awaitingReplySince: null,
      },
      comments: [
        {
          id: "comment_1",
          visibility: "internal",
          body: "Reproduced on Safari.",
          editedAt: null,
          createdAt: new Date("2026-12-14T10:00:00Z"),
          author: {
            kind: "user",
            name: "Alex Martin",
            image: "avatars/alex.png",
          },
          permissions: { edit: true, delete: true },
        },
      ],
      activityEntries: [
        {
          id: "entry_1",
          type: "feedback.status_changed",
          data: { previousStatus: "new", newStatus: "in_progress" },
          createdAt: new Date("2026-12-14T11:00:00Z"),
          actor: { kind: "api", name: "CI bot" },
        },
      ],
    });
    const order = [{ createdAt: "asc" }, { id: "asc" }];
    expect(db.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feedbackId: "feedback_1" },
        orderBy: order,
      }),
    );
    expect(db.activityEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feedbackId: "feedback_1" },
        orderBy: order,
      }),
    );
  });

  it("shows the kept name of a Comment's author once the User is gone", async () => {
    const db = fakeDb({
      comments: [{ ...storedNote, authorUserId: null, authorUser: null }],
    });

    const { comments } = await getFeedbackConversation(input, db);

    expect(comments[0]?.author).toEqual({
      kind: "user",
      name: "Alex Martin",
      image: null,
    });
  });

  it("shows the kept name of a Comment's author who left the Organization", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          authorName: "Alex Martin",
          authorUser: { name: "Alex M.", image: null, members: [] },
        },
      ],
    });

    const { comments } = await getFeedbackConversation(input, db);

    expect(comments[0]?.author.name).toBe("Alex Martin");
  });

  it("names an Actor who left the Organization by the kept copy", async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          actorKind: "user",
          actorName: "Sam Lee",
          actorToken: null,
          actorUser: { name: "Samuel Lee", members: [] },
        },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(input, db);

    expect(activityEntries[0]?.actor.name).toBe("Sam Lee");
  });

  it("lets the author edit and delete their Comment, and nobody else edit it", async () => {
    const theirs = { ...storedNote, id: "comment_2", authorUserId: "user_2" };

    const asMember = await getFeedbackConversation(
      input,
      fakeDb({ comments: [storedNote, theirs] }),
    );
    expect(asMember.comments.map(({ permissions }) => permissions)).toEqual([
      { edit: true, delete: true },
      { edit: false, delete: false },
    ]);

    const asAdmin = await getFeedbackConversation(
      input,
      fakeDb({ comments: [theirs], membership: { role: "admin" } }),
    );
    expect(asAdmin.comments[0]?.permissions).toEqual({
      edit: false,
      delete: true,
    });
  });

  it("returns the deletion of a Comment with its kind and author", async () => {
    const deletion = {
      visibility: "reviewer",
      author: { kind: "reviewer", id: "reviewer_1", name: "Jane Client" },
    };
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          type: "feedback.comment_deleted",
          data: deletion,
        },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(input, db);

    expect(activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.comment_deleted",
        data: deletion,
      }),
    ]);
  });

  it("returns a Reviewer's Reply under the Reviewer's current name", async () => {
    const db = fakeDb({
      comments: [
        {
          ...storedNote,
          visibility: "reviewer",
          body: "Still broken.",
          authorKind: "reviewer",
          authorName: "Jane",
          authorUserId: null,
          authorUser: null,
          authorReviewer: { name: "Jane Client" },
        },
      ],
    });

    const { comments } = await getFeedbackConversation(input, db);

    expect(comments[0]).toMatchObject({
      visibility: "reviewer",
      author: { kind: "reviewer", name: "Jane Client", image: null },
    });
  });

  it("names an Actor by its current name, and by the kept copy once its record is gone", async () => {
    const db = fakeDb({
      activityEntries: [
        { ...storedStatusChange, actorToken: { name: "Renamed bot" } },
        { ...storedStatusChange, id: "entry_2", actorToken: null },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(input, db);

    expect(activityEntries.map(({ actor }) => actor.name)).toEqual([
      "Renamed bot",
      "CI bot",
    ]);
  });

  it("returns the creation entry with its origin", async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          type: "feedback.created",
          data: { origin: "video" },
          actorKind: "reviewer",
          actorName: "Jane Client",
          actorToken: null,
          actorReviewer: { name: "Jane Client" },
        },
      ],
    });

    const { activityEntries } = await getFeedbackConversation(input, db);

    expect(activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.created",
        data: { origin: "video" },
        actor: { kind: "reviewer", name: "Jane Client" },
      }),
    ]);
  });

  it("says since when a Feedback is Awaiting reply", async () => {
    const since = new Date("2026-12-15T08:00:00Z");
    const db = fakeDb({
      feedback: { ...storedFeedback, awaitingReplySince: since },
    });

    const conversation = await getFeedbackConversation(input, db);

    expect(conversation.feedback.awaitingReplySince).toEqual(since);
  });

  it('returns a "No reply needed" entry with its Actor', async () => {
    const db = fakeDb({
      activityEntries: [
        {
          ...storedStatusChange,
          id: "entry_2",
          type: "feedback.reply_not_needed",
          data: {},
          actorKind: "user",
          actorName: "Sam Lee",
          actorToken: null,
        },
      ],
    });

    const conversation = await getFeedbackConversation(input, db);

    expect(conversation.activityEntries).toEqual([
      expect.objectContaining({
        type: "feedback.reply_not_needed",
        data: {},
        actor: { kind: "user", name: "Sam Lee" },
      }),
    ]);
  });

  it("leaves out an entry it cannot read", async () => {
    const db = fakeDb({
      activityEntries: [
        { ...storedStatusChange, type: "feedback.unknown" },
        { ...storedStatusChange, id: "entry_2", data: {} },
      ],
    });

    await expect(getFeedbackConversation(input, db)).resolves.toMatchObject({
      activityEntries: [],
    });
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      getFeedbackConversation(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(getFeedbackConversation(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.comment.findMany).not.toHaveBeenCalled();
    expect(db.activityEntry.findMany).not.toHaveBeenCalled();
  });
});
