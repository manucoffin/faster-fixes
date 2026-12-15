import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CommentWouldBeEmptyError } from "../_helpers/attachment-refusal";
import { deleteAttachment } from "./delete-attachment";

const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

type FakeDb = NonNullable<Parameters<typeof deleteAttachment>[1]>;

const base = {
  id: "attachment_1",
  organizationId: "org_1",
  assetId: "asset_1",
  filename: "brief.pdf",
  feedbackId: null as string | null,
  commentId: null as string | null,
  uploaderKind: "api",
  uploaderUserId: null as string | null,
  uploaderReviewerId: null,
  uploaderTokenId: "token_1",
  feedback: null as { projectId: string } | null,
  comment: null as {
    feedbackId: string;
    body: string;
    authorKind: string;
    authorUserId: string | null;
    authorTokenId: string | null;
    feedback: { projectId: string };
  } | null,
};

const ofFeedback = {
  ...base,
  feedbackId: "feedback_1",
  feedback: { projectId: "project_1" },
};

function ofComment(body = "See the log.") {
  return {
    ...base,
    commentId: "comment_1",
    comment: {
      feedbackId: "feedback_1",
      body,
      authorKind: "user",
      authorUserId: "user_author",
      authorTokenId: null,
      feedback: { projectId: "project_1" },
    },
  };
}

function fakeDb({
  row = ofFeedback as typeof base | null,
  attachmentsOnComment = 2,
  role = "member" as string | null,
} = {}) {
  let stored = row;
  const db = {
    attachment: {
      findFirst: vi.fn().mockImplementation(async () => stored),
      count: vi.fn().mockResolvedValue(attachmentsOnComment),
      deleteMany: vi.fn().mockImplementation(async () => {
        const count = stored ? 1 : 0;
        stored = null;
        return { count };
      }),
      // What is left of the freed rows: nothing once deleted.
      findMany: vi
        .fn()
        .mockImplementation(async () => (stored ? [stored] : [])),
    },
    asset: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Release bot" }),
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
    activityEntry: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(
    async (callback: (tx: typeof db) => unknown) => callback(db),
  );
  return db as unknown as FakeDb & typeof db;
}

const input = {
  attachmentId: "attachment_1",
  organizationId: "org_1",
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
  writes: { feedbacks: true, comments: true },
};

beforeEach(() => {
  deleteStorageObjects.mockClear();
});

describe("deleteAttachment", () => {
  it("removes an Attachment of a Feedback, frees its file and records the removal", async () => {
    const db = fakeDb();

    await deleteAttachment(input, db);

    expect(db.attachment.deleteMany).toHaveBeenCalledWith({
      where: { id: "attachment_1", feedbackId: "feedback_1", commentId: null },
    });
    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: "feedback_1",
        type: "feedback.attachment_removed",
        data: { filename: "brief.pdf", parent: "feedback" },
        actorKind: "api",
        actorTokenId: "token_1",
        actorName: "Release bot",
      }) as unknown,
    });
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "attachments/org_1/attachment_1/file",
    ]);
    expect(db.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_1"] } },
    });
  });

  it("records an Attachment of a Comment under the Comment's Feedback", async () => {
    const db = fakeDb({ row: ofComment() });

    await deleteAttachment(input, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: "feedback_1",
        data: { filename: "brief.pdf", parent: "comment" },
      }) as unknown,
    });
  });

  it("removes an unattached Attachment for its uploader, recording nothing", async () => {
    const db = fakeDb({ row: base });

    await deleteAttachment(input, db);

    expect(db.attachment.deleteMany).toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
    expect(deleteStorageObjects).toHaveBeenCalled();
  });

  it.each([
    [
      "an Attachment of a Feedback without the Feedback write",
      ofFeedback,
      { writes: { feedbacks: false, comments: true } },
    ],
    [
      "an Attachment of a Comment without the Comment write",
      ofComment(),
      { writes: { feedbacks: true, comments: false } },
    ],
    [
      "an Attachment of a Project the token does not cover",
      ofFeedback,
      { projectIds: ["project_2"] },
    ],
    [
      "an unattached Attachment of another uploader",
      { ...base, uploaderTokenId: "token_2" },
      {},
    ],
  ])("answers %s as missing", async (_case, row, overrides) => {
    const db = fakeDb({ row });

    await expect(
      deleteAttachment({ ...input, ...overrides }, db),
    ).rejects.toThrow(new NotFoundError("Attachment not found."));
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("answers an unknown Attachment as missing", async () => {
    await expect(
      deleteAttachment(input, fakeDb({ row: null })),
    ).rejects.toThrow(NotFoundError);
  });

  it("keeps the last Attachment of a Comment with no body", async () => {
    const db = fakeDb({ row: ofComment("  "), attachmentsOnComment: 1 });

    await expect(deleteAttachment(input, db)).rejects.toThrow(
      CommentWouldBeEmptyError,
    );
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("removes one of several Attachments of a Comment with no body", async () => {
    const db = fakeDb({ row: ofComment(""), attachmentsOnComment: 2 });

    await deleteAttachment(input, db);

    expect(db.attachment.deleteMany).toHaveBeenCalled();
  });

  it("answers missing when the Attachment went since the read", async () => {
    const db = fakeDb();
    db.attachment.deleteMany.mockResolvedValue({ count: 0 });

    await expect(deleteAttachment(input, db)).rejects.toThrow(NotFoundError);
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });
});

describe("deleteAttachment by a Member", () => {
  const byMember = (userId: string) => ({
    attachmentId: "attachment_1",
    actor: { kind: "user" as const, userId },
  });

  it("lets the author of a Comment remove one of its files, named as Actor", async () => {
    const db = fakeDb({ row: ofComment(), role: "member" });

    await deleteAttachment(byMember("user_author"), db);

    expect(db.member.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org_1", userId: "user_author" },
      }),
    );
    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: "feedback_1",
        type: "feedback.attachment_removed",
        data: { filename: "brief.pdf", parent: "comment" },
        actorKind: "user",
        actorUserId: "user_author",
        actorName: "Sam Lee",
      }) as unknown,
    });
    expect(deleteStorageObjects).toHaveBeenCalled();
  });

  it.each(["owner", "admin"])(
    "lets an %s remove a file of another Member's Comment and of the Feedback",
    async (role) => {
      for (const row of [ofComment(), ofFeedback]) {
        const db = fakeDb({ row, role });

        await deleteAttachment(byMember("user_other"), db);

        expect(db.attachment.deleteMany).toHaveBeenCalled();
      }
    },
  );

  it("refuses a Member who is not the author a file of a Comment", async () => {
    const db = fakeDb({ row: ofComment(), role: "member" });

    await expect(deleteAttachment(byMember("user_other"), db)).rejects.toThrow(
      ForbiddenError,
    );
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("refuses a file of the Feedback to a Member who is not owner or admin", async () => {
    const db = fakeDb({ row: ofFeedback, role: "member" });

    await expect(deleteAttachment(byMember("user_author"), db)).rejects.toThrow(
      new ForbiddenError("Only an owner or an admin can remove this file."),
    );
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses someone outside the Organization", async () => {
    const db = fakeDb({ row: ofFeedback, role: null });

    await expect(deleteAttachment(byMember("user_author"), db)).rejects.toThrow(
      ForbiddenError,
    );
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
  });

  it("answers an unattached Attachment of another uploader as missing", async () => {
    const db = fakeDb({
      row: { ...base, uploaderKind: "user", uploaderUserId: "user_2" },
      role: "owner",
    });

    await expect(deleteAttachment(byMember("user_1"), db)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("keeps the last file of a Comment with no text, even for its author", async () => {
    const db = fakeDb({ row: ofComment(""), attachmentsOnComment: 1 });

    await expect(deleteAttachment(byMember("user_author"), db)).rejects.toThrow(
      CommentWouldBeEmptyError,
    );
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
  });
});
