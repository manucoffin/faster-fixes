import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { updateComment } from "./update-comment";

type FakeDb = NonNullable<Parameters<typeof updateComment>[1]>;

const storedComment = {
  authorKind: "user",
  authorUserId: "user_1",
  authorTokenId: null,
  feedback: { project: { organizationId: "org_1" } },
};

function fakeDb({
  comment = storedComment as Record<string, unknown> | null,
  membership = {
    role: "member",
    user: { name: "Alex Martin", email: "alex@example.com" },
  } as Record<string, unknown> | null,
  token = { name: "Release bot" } as { name: string } | null,
} = {}) {
  return {
    comment: {
      findUnique: vi.fn().mockResolvedValue(comment),
      findFirst: vi.fn().mockResolvedValue(comment),
      update: vi.fn().mockResolvedValue({ id: "comment_1" }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: { findUnique: vi.fn().mockResolvedValue(token) },
  } as unknown as FakeDb & {
    comment: {
      update: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
}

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
