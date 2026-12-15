import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AttachmentNotAttachableError } from "../_helpers/attachment-refusal";
import { updateComment } from "./update-comment";

const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

type FakeDb = NonNullable<Parameters<typeof updateComment>[1]>;

const storedComment = {
  feedbackId: "feedback_1",
  body: "Reproduced on Chrome.",
  authorKind: "user",
  authorUserId: "user_1",
  authorTokenId: null,
  feedback: { project: { organizationId: "org_1" } },
};

type AttachmentRow = {
  id: string;
  organizationId: string;
  assetId: string | null;
  filename: string;
  state: string;
  feedbackId: string | null;
  commentId: string | null;
  uploaderKind: string;
  uploaderUserId: string | null;
  uploaderTokenId: string | null;
};

/** A ready Attachment of the org, uploaded by `user_1` unless overridden. */
function attachment(
  id: string,
  overrides: Partial<AttachmentRow> = {},
): AttachmentRow {
  return {
    id,
    organizationId: "org_1",
    assetId: `asset_${id}`,
    filename: `${id}.pdf`,
    state: "ready",
    feedbackId: null,
    commentId: null,
    uploaderKind: "user",
    uploaderUserId: "user_1",
    uploaderTokenId: null,
    ...overrides,
  };
}

function matches(row: AttachmentRow, where: Record<string, unknown>) {
  return Object.entries(where).every(([field, value]) =>
    value !== null && typeof value === "object" && "in" in value
      ? (value.in as unknown[]).includes(row[field as keyof AttachmentRow])
      : (row[field as keyof AttachmentRow] ?? null) === value,
  );
}

function fakeDb({
  comment = storedComment as Record<string, unknown> | null,
  membership = {
    role: "member",
    user: { name: "Alex Martin", email: "alex@example.com" },
  } as Record<string, unknown> | null,
  token = { name: "Release bot" } as { name: string } | null,
  attachments = [] as AttachmentRow[],
} = {}) {
  const rows = [...attachments];
  const db = {
    comment: {
      findUnique: vi.fn().mockResolvedValue(comment),
      findFirst: vi.fn().mockResolvedValue(comment),
      update: vi.fn().mockResolvedValue({ id: "comment_1" }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: { findUnique: vi.fn().mockResolvedValue(token) },
    attachment: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        rows.filter((row) => matches(row, where)),
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Partial<AttachmentRow>;
        }) => {
          const hit = rows.filter((row) => matches(row, where));
          hit.forEach((row) => Object.assign(row, data));
          return { count: hit.length };
        },
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) => {
          const hit = rows.filter((row) => matches(row, where));
          hit.forEach((row) => rows.splice(rows.indexOf(row), 1));
          return { count: hit.length };
        },
      ),
    },
    asset: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    activityEntry: { createMany: vi.fn().mockResolvedValue({ count: 0 }) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(
    async (callback: (tx: typeof db) => unknown) => callback(db),
  );
  return Object.assign(db as unknown as FakeDb, { rows }) as FakeDb & {
    rows: AttachmentRow[];
  } & typeof db;
}

beforeEach(() => {
  deleteStorageObjects.mockClear();
});

const input = {
  commentId: "comment_1",
  body: "Reproduced on Safari 18 only.",
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("updateComment", () => {
  it("replaces the body of the author's Comment and marks it edited", async () => {
    const db = fakeDb();

    await expect(updateComment(input, db)).resolves.toEqual({
      id: "comment_1",
    });
    expect(db.comment.update).toHaveBeenCalledWith({
      where: { id: "comment_1" },
      data: {
        body: "Reproduced on Safari 18 only.",
        editedAt: expect.any(Date) as unknown,
      },
      select: { id: true },
    });
    expect(db.activityEntry.createMany).not.toHaveBeenCalled();
  });

  describe("the list of Attachments", () => {
    const onComment = (id: string) =>
      attachment(id, { commentId: "comment_1" });

    it("keeps the ids already on it, attaches the new ones and deletes those left out", async () => {
      const db = fakeDb({
        attachments: [
          onComment("kept"),
          onComment("dropped"),
          attachment("new"),
        ],
      });

      await updateComment(
        {
          commentId: "comment_1",
          actor: input.actor,
          attachmentIds: ["kept", "new"],
        },
        db,
      );

      expect(db.rows.map((row) => [row.id, row.commentId]).sort()).toEqual([
        ["kept", "comment_1"],
        ["new", "comment_1"],
      ]);
      expect(db.comment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            body: "Reproduced on Chrome.",
            editedAt: expect.any(Date) as unknown,
          },
        }),
      );
      expect(deleteStorageObjects).toHaveBeenCalledWith([
        "attachments/org_1/dropped/file",
      ]);
      expect(db.asset.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["asset_dropped"] } },
      });
    });

    it("writes one `feedback.attachment_removed` entry per Attachment removed, with the editor as Actor", async () => {
      const db = fakeDb({
        attachments: [onComment("a"), onComment("b"), onComment("c")],
      });

      await updateComment(
        { commentId: "comment_1", actor: input.actor, attachmentIds: ["c"] },
        db,
      );

      expect(db.activityEntry.createMany).toHaveBeenCalledWith({
        data: ["a", "b"].map((id): unknown =>
          expect.objectContaining({
            feedbackId: "feedback_1",
            type: "feedback.attachment_removed",
            data: { filename: `${id}.pdf`, parent: "comment" },
            actorKind: "user",
            actorUserId: "user_1",
            actorName: "Alex Martin",
          }),
        ),
      });
    });

    it("writes nothing to the Activity for an Attachment added", async () => {
      const db = fakeDb({ attachments: [attachment("new")] });

      await updateComment(
        { commentId: "comment_1", actor: input.actor, attachmentIds: ["new"] },
        db,
      );

      expect(db.rows[0]?.commentId).toBe("comment_1");
      expect(db.activityEntry.createMany).not.toHaveBeenCalled();
      expect(deleteStorageObjects).not.toHaveBeenCalled();
    });

    it("removes them all with an empty list, keeping the body", async () => {
      const db = fakeDb({ attachments: [onComment("a")] });

      await updateComment(
        { commentId: "comment_1", actor: input.actor, attachmentIds: [] },
        db,
      );

      expect(db.rows).toEqual([]);
    });

    it("accepts an empty body while an Attachment stays", async () => {
      const db = fakeDb({ attachments: [onComment("a")] });

      await expect(updateComment({ ...input, body: "" }, db)).resolves.toEqual({
        id: "comment_1",
      });
    });

    it("refuses an edit leaving neither a body nor an Attachment", async () => {
      const db = fakeDb({
        comment: { ...storedComment, body: "" },
        attachments: [onComment("a")],
      });

      await expect(
        updateComment(
          { commentId: "comment_1", actor: input.actor, attachmentIds: [] },
          db,
        ),
      ).rejects.toThrow(new BadRequestError("Write a comment first."));
      expect(db.rows).toHaveLength(1);
      expect(db.comment.update).not.toHaveBeenCalled();
    });

    it("refuses more than five", async () => {
      const ids = ["a", "b", "c", "d", "e", "f"];
      const db = fakeDb({ attachments: ids.map((id) => attachment(id)) });

      await expect(
        updateComment(
          { commentId: "comment_1", actor: input.actor, attachmentIds: ids },
          db,
        ),
      ).rejects.toThrow(BadRequestError);
      expect(db.comment.update).not.toHaveBeenCalled();
    });

    it.each([
      [
        "uploaded by another Member",
        attachment("new", { uploaderUserId: "user_2" }),
        "attachment_not_found",
      ],
      [
        "still uploading",
        attachment("new", { state: "uploading" }),
        "attachment_not_ready",
      ],
      [
        "attached to another Comment",
        attachment("new", { commentId: "comment_2" }),
        "attachment_already_attached",
      ],
    ])(
      "refuses a new id %s at its place in the list, changing nothing",
      async (_case, row, reason) => {
        const db = fakeDb({ attachments: [onComment("kept"), row] });

        const error = await updateComment(
          {
            commentId: "comment_1",
            actor: input.actor,
            attachmentIds: ["kept", "new"],
          },
          db,
        ).catch((thrown: unknown) => thrown);

        expect(error).toBeInstanceOf(AttachmentNotAttachableError);
        expect(error).toMatchObject({ reason, index: 1 });
        expect(db.comment.update).not.toHaveBeenCalled();
      },
    );

    it("refuses an id already on the Comment named twice", async () => {
      const db = fakeDb({ attachments: [onComment("kept")] });

      await expect(
        updateComment(
          {
            commentId: "comment_1",
            actor: input.actor,
            attachmentIds: ["kept", "kept"],
          },
          db,
        ),
      ).rejects.toMatchObject({
        reason: "attachment_already_attached",
        index: 1,
      });
    });

    it("leaves the Attachments alone when the edit names none", async () => {
      const db = fakeDb({ attachments: [onComment("a")] });

      await updateComment(input, db);

      expect(db.rows).toHaveLength(1);
      expect(db.activityEntry.createMany).not.toHaveBeenCalled();
    });
  });

  it("refuses a Member who did not write the Comment, an owner included", async () => {
    const db = fakeDb({
      comment: { ...storedComment, authorUserId: "user_2" },
    });

    await expect(updateComment(input, db)).rejects.toThrow(
      new ForbiddenError("Only the author can edit this comment."),
    );
    expect(db.comment.update).not.toHaveBeenCalled();
  });

  it.each([
    ["a Reviewer's Reply", { authorKind: "reviewer", authorUserId: null }],
    [
      "a Comment written through an API token",
      { authorKind: "api", authorUserId: null, authorTokenId: "token_1" },
    ],
  ])("refuses to edit %s", async (_case, author) => {
    const db = fakeDb({ comment: { ...storedComment, ...author } });

    await expect(updateComment(input, db)).rejects.toThrow(ForbiddenError);
    expect(db.comment.update).not.toHaveBeenCalled();
  });

  it("refuses an empty body", async () => {
    const db = fakeDb();

    await expect(updateComment({ ...input, body: "  " }, db)).rejects.toThrow(
      new BadRequestError("Write a comment first."),
    );
    expect(db.comment.update).not.toHaveBeenCalled();
  });

  it("refuses a User who is no longer a Member", async () => {
    const db = fakeDb({ membership: null });

    await expect(updateComment(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
  });

  it("reports an unknown Comment as not found", async () => {
    await expect(
      updateComment(input, fakeDb({ comment: null })),
    ).rejects.toThrow(new NotFoundError("Comment not found."));
  });

  describe("through an API token", () => {
    const asToken = {
      commentId: "comment_1",
      body: "Deployed in 2.4.1.",
      actor: { kind: "api" as const, apiTokenId: "token_1" },
      projectIds: ["project_1"],
      feedbackId: "feedback_1",
    };
    const tokenComment = {
      ...storedComment,
      authorKind: "api",
      authorUserId: null,
      authorTokenId: "token_1",
    };

    it("edits a Comment written through that exact token", async () => {
      const db = fakeDb({ comment: tokenComment });

      await expect(updateComment(asToken, db)).resolves.toEqual({
        id: "comment_1",
      });
      expect(db.comment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "comment_1",
            feedbackId: "feedback_1",
            feedback: { projectId: { in: ["project_1"] } },
          },
        }),
      );
    });

    it.each([
      ["another token", { authorTokenId: "token_2" }],
      [
        "a Member",
        { authorKind: "user", authorUserId: "user_1", authorTokenId: null },
      ],
    ])("refuses a Comment written by %s", async (_case, author) => {
      const db = fakeDb({ comment: { ...tokenComment, ...author } });

      await expect(updateComment(asToken, db)).rejects.toThrow(
        new ForbiddenError("Only the author can edit this comment."),
      );
      expect(db.comment.update).not.toHaveBeenCalled();
    });

    it("reports a Comment outside the token's reach as not found", async () => {
      await expect(
        updateComment(asToken, fakeDb({ comment: null })),
      ).rejects.toThrow(new NotFoundError("Comment not found."));
    });
  });
});
