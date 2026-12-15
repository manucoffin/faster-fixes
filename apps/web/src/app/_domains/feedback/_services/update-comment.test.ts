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
  feedback: { project: { organizationId: "org_1" } },
};

function fakeDb({
  comment = storedComment as Record<string, unknown> | null,
  membership = { id: "member_1" } as { id: string } | null,
} = {}) {
  return {
    comment: {
      findUnique: vi.fn().mockResolvedValue(comment),
      update: vi.fn().mockResolvedValue({ id: "comment_1" }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  } as unknown as FakeDb & { comment: { update: ReturnType<typeof vi.fn> } };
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
      { authorKind: "api", authorUserId: null },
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
});
