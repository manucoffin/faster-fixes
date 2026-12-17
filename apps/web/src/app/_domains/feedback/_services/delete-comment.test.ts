import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteComment } from "./delete-comment";

const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const attachmentFilesOfComment = [
  {
    id: "attachment_1",
    organizationId: "org_1",
    assetId: "asset_attachment_1",
  },
  {
    id: "attachment_2",
    organizationId: "org_1",
    assetId: "asset_attachment_2",
  },
];

type FakeDb = NonNullable<Parameters<typeof deleteComment>[1]>;

const storedNote = {
  feedbackId: "feedback_1",
  visibility: "internal",
  body: "The client's card number is in the screenshot.",
  authorKind: "user",
  authorUserId: "user_1",
  authorReviewerId: null,
  authorTokenId: null,
  authorName: "Alex Martin",
  authorClientName: null,
  feedback: { project: { organizationId: "org_1" } },
};

const storedReply = {
  ...storedNote,
  visibility: "reviewer",
  authorKind: "reviewer",
  authorUserId: null,
  authorReviewerId: "reviewer_1",
  authorName: "Jane Client",
};

function fakeDb({
  comment = storedNote as Record<string, unknown> | null,
  role = "member" as string | null,
  deletedCount = 1,
  awaiting = { awaitingReplySince: null, replyAnsweredAt: null } as {
    awaitingReplySince: Date | null;
    replyAnsweredAt: Date | null;
  },
  remainingReply = null as { createdAt: Date } | null,
  attachmentFiles = [] as typeof attachmentFilesOfComment,
} = {}) {
  const db = {
    comment: {
      findUnique: vi.fn().mockResolvedValue(comment),
      deleteMany: vi.fn().mockResolvedValue({ count: deletedCount }),
      findFirst: vi.fn().mockResolvedValue(remainingReply),
    },
    feedback: {
      findUnique: vi.fn().mockResolvedValue(awaiting),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    member: {
      findFirst: vi
        .fn()
        .mockResolvedValue(
          role
            ? { role, user: { name: "Sam Lee", email: "sam@example.com" } }
            : null,
        ),
    },
    attachment: {
      // The files as read before the deletion; gone once it ran.
      findMany: vi.fn(({ where }: { where: { id?: unknown } }) =>
        Promise.resolve(where.id ? [] : attachmentFiles),
      ),
    },
    asset: { deleteMany: vi.fn() },
    activityEntry: { create: vi.fn() },
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Moderation bot" }),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as FakeDb & {
    comment: {
      deleteMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    feedback: { updateMany: ReturnType<typeof vi.fn> };
    activityEntry: { create: ReturnType<typeof vi.fn> };
    attachment: { findMany: ReturnType<typeof vi.fn> };
    asset: { deleteMany: ReturnType<typeof vi.fn> };
  };
}

const asAuthor = { kind: "user" as const, userId: "user_1" };
const asOther = { kind: "user" as const, userId: "user_2" };

describe("deleteComment", () => {
  beforeEach(() => {
    deleteStorageObjects.mockClear();
  });

  it("lets the author delete their Comment and records the kind and author, never the text", async () => {
    const db = fakeDb();

    await expect(
      deleteComment({ commentId: "comment_1", actor: asAuthor }, db),
    ).resolves.toEqual({ id: "comment_1" });

    expect(db.comment.deleteMany).toHaveBeenCalledWith({
      where: { id: "comment_1" },
    });
    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: {
        feedbackId: "feedback_1",
        type: "feedback.comment_deleted",
        data: {
          visibility: "internal",
          author: { kind: "user", id: "user_1", name: "Alex Martin" },
        },
        actorKind: "user",
        actorUserId: "user_1",
        actorReviewerId: null,
        actorTokenId: null,
        actorTracker: null,
        actorName: "Sam Lee",
        actorClientName: null,
      },
    });
    expect(JSON.stringify(db.activityEntry.create.mock.calls)).not.toContain(
      "card number",
    );
  });

  it("keeps the MCP client of the deleted Comment's author and of the Member deleting it", async () => {
    const db = fakeDb({
      comment: { ...storedNote, authorClientName: "Claude Code" },
    });

    await deleteComment(
      {
        commentId: "comment_1",
        actor: { ...asAuthor, clientName: "Codex" },
      },
      db,
    );

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        data: {
          visibility: "internal",
          author: {
            kind: "user",
            id: "user_1",
            name: "Alex Martin",
            clientName: "Claude Code",
          },
        },
        actorUserId: "user_1",
        actorClientName: "Codex",
      }),
    });
  });

  it("frees the files of the Comment's Attachments", async () => {
    const db = fakeDb({ attachmentFiles: attachmentFilesOfComment });

    await deleteComment({ commentId: "comment_1", actor: asAuthor }, db);

    expect(db.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: { commentId: "comment_1" },
      select: { id: true, organizationId: true, assetId: true },
    });
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "attachments/org_1/attachment_1/file",
      "attachments/org_1/attachment_2/file",
    ]);
    expect(db.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_attachment_1", "asset_attachment_2"] } },
    });
  });

  it("frees no file when the Comment is refused", async () => {
    const db = fakeDb({ attachmentFiles: attachmentFilesOfComment });

    await expect(
      deleteComment({ commentId: "comment_1", actor: asOther }, db),
    ).rejects.toThrow();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it.each(["owner", "admin"])(
    "lets an %s delete a Reviewer's Reply",
    async (role) => {
      const db = fakeDb({ comment: storedReply, role });

      await deleteComment({ commentId: "comment_1", actor: asOther }, db);

      expect(db.comment.deleteMany).toHaveBeenCalled();
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: {
            visibility: "reviewer",
            author: { kind: "reviewer", id: "reviewer_1", name: "Jane Client" },
          },
          actorUserId: "user_2",
        }) as unknown,
      });
    },
  );

  it("ends Awaiting reply when the only unanswered Reply is deleted", async () => {
    const db = fakeDb({
      comment: storedReply,
      role: "owner",
      awaiting: {
        awaitingReplySince: new Date("2026-12-15T10:00:00Z"),
        replyAnsweredAt: new Date("2026-12-15T09:00:00Z"),
      },
    });

    await deleteComment({ commentId: "comment_1", actor: asOther }, db);

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { awaitingReplySince: null },
    });
  });

  it("moves the start of Awaiting reply to the older unanswered Reply left", async () => {
    const older = new Date("2026-12-15T09:30:00Z");
    const db = fakeDb({
      comment: storedReply,
      role: "owner",
      awaiting: {
        awaitingReplySince: older,
        replyAnsweredAt: new Date("2026-12-15T09:00:00Z"),
      },
      remainingReply: { createdAt: older },
    });

    await deleteComment({ commentId: "comment_1", actor: asOther }, db);

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { awaitingReplySince: older },
    });
  });

  it("does not restart Awaiting reply when a Reply of the team is deleted", async () => {
    const db = fakeDb({
      comment: { ...storedNote, visibility: "reviewer" },
      awaiting: {
        awaitingReplySince: null,
        replyAnsweredAt: new Date("2026-12-15T09:00:00Z"),
      },
      remainingReply: { createdAt: new Date("2026-12-15T08:00:00Z") },
    });

    await deleteComment({ commentId: "comment_1", actor: asAuthor }, db);

    expect(db.feedback.updateMany).not.toHaveBeenCalled();
  });

  it("refuses another Member", async () => {
    const db = fakeDb({ role: "member" });

    await expect(
      deleteComment({ commentId: "comment_1", actor: asOther }, db),
    ).rejects.toThrow(
      new ForbiddenError(
        "Only the author, an owner or an admin can delete this comment.",
      ),
    );
    expect(db.comment.deleteMany).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    const db = fakeDb({ role: null });

    await expect(
      deleteComment({ commentId: "comment_1", actor: asAuthor }, db),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("records nothing for a Comment deleted in the meantime", async () => {
    const db = fakeDb({ deletedCount: 0 });

    await expect(
      deleteComment({ commentId: "comment_1", actor: asAuthor }, db),
    ).rejects.toThrow(new NotFoundError("Comment not found."));
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  it("reports an unknown Comment as not found", async () => {
    await expect(
      deleteComment(
        { commentId: "comment_1", actor: asAuthor },
        fakeDb({ comment: null }),
      ),
    ).rejects.toThrow(new NotFoundError("Comment not found."));
  });

  describe("through an API token", () => {
    const asToken = {
      commentId: "comment_1",
      actor: { kind: "api" as const, apiTokenId: "token_9" },
      projectIds: ["project_1"],
      feedbackId: "feedback_1",
    };

    /** The token's lookup reads `comment`; the Awaiting reply recheck reads none left. */
    function fakeTokenDb(comment: Record<string, unknown> | null) {
      const db = fakeDb({ role: null });
      db.comment.findFirst.mockReset();
      db.comment.findFirst.mockResolvedValueOnce(comment);
      db.comment.findFirst.mockResolvedValue(null);
      return db;
    }

    it("deletes a Comment it did not write, a Reviewer's Reply included, and records the token as Actor", async () => {
      const db = fakeTokenDb(storedReply);

      await expect(deleteComment(asToken, db)).resolves.toEqual({
        id: "comment_1",
      });

      expect(db.comment.findFirst).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: {
            id: "comment_1",
            feedbackId: "feedback_1",
            feedback: { projectId: { in: ["project_1"] } },
          },
        }),
      );
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: "feedback.comment_deleted",
          data: {
            visibility: "reviewer",
            author: { kind: "reviewer", id: "reviewer_1", name: "Jane Client" },
          },
          actorKind: "api",
          actorTokenId: "token_9",
          actorName: "Moderation bot",
        }) as unknown,
      });
    });

    it("reports a Comment outside the token's reach as not found and records nothing", async () => {
      const db = fakeTokenDb(null);

      await expect(deleteComment(asToken, db)).rejects.toThrow(
        new NotFoundError("Comment not found."),
      );
      expect(db.comment.deleteMany).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });
  });
});
