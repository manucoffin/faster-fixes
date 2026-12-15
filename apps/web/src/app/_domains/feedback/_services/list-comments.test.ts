import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { listComments } from "./list-comments";

type FakeDb = NonNullable<Parameters<typeof listComments>[1]>;

const storedNote = {
  id: "comment_1",
  visibility: "internal",
  body: "Reproduced on Safari.",
  editedAt: null,
  createdAt: new Date("2026-12-14T10:00:00Z"),
  authorKind: "user",
  authorName: "Alex Martin",
  authorUser: { name: "Alex Martin", image: "avatars/alex.png" },
};

function fakeDb({
  feedback = { project: { organizationId: "org_1" } } as {
    project: { organizationId: string };
  } | null,
  membership = { id: "member_1" } as { id: string } | null,
  comments = [storedNote] as unknown[],
} = {}) {
  return {
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    comment: { findMany: vi.fn().mockResolvedValue(comments) },
  } as unknown as FakeDb & { comment: { findMany: ReturnType<typeof vi.fn> } };
}

const input = { feedbackId: "feedback_1", userId: "user_1" };

describe("listComments", () => {
  it("returns the conversation oldest first with each author", async () => {
    const db = fakeDb();

    await expect(listComments(input, db)).resolves.toEqual([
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
      },
    ]);
    expect(db.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feedbackId: "feedback_1" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("shows the kept name once the User is gone", async () => {
    const db = fakeDb({
      comments: [{ ...storedNote, authorUser: null }],
    });

    const [comment] = await listComments(input, db);

    expect(comment?.author).toEqual({
      kind: "user",
      name: "Alex Martin",
      image: null,
    });
  });

  it("returns an empty conversation", async () => {
    await expect(
      listComments(input, fakeDb({ comments: [] })),
    ).resolves.toEqual([]);
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      listComments(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(listComments(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.comment.findMany).not.toHaveBeenCalled();
  });
});
