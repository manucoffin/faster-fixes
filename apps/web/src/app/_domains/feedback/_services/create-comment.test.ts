import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { createComment } from "./create-comment";

type FakeDb = NonNullable<Parameters<typeof createComment>[1]>;

function fakeDb({
  feedback = { project: { organizationId: "org_1" } } as {
    project: { organizationId: string };
  } | null,
  membership = { user: { name: "Alex Martin", email: "alex@example.com" } } as {
    user: { name: string; email: string };
  } | null,
} = {}) {
  const db = {
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      findFirst: vi.fn().mockResolvedValue(feedback && { id: "feedback_1" }),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Release bot" }),
    },
    comment: {
      create: vi
        .fn()
        .mockResolvedValue({ id: "comment_1", createdAt: CREATED_AT }),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as FakeDb & {
    feedback: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    comment: { create: ReturnType<typeof vi.fn> };
  };
}

const CREATED_AT = new Date("2026-12-15T10:00:00Z");

const input = {
  feedbackId: "feedback_1",
  body: "The button overlaps on **Safari** only.",
  visibility: "internal" as const,
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("createComment", () => {
  it("stores an Internal note written by a Member under their name", async () => {
    const db = fakeDb();

    await expect(createComment(input, db)).resolves.toEqual({
      id: "comment_1",
    });
    expect(db.comment.create).toHaveBeenCalledWith({
      data: {
        feedbackId: "feedback_1",
        visibility: "internal",
        body: "The button overlaps on **Safari** only.",
        authorKind: "user",
        authorUserId: "user_1",
        authorName: "Alex Martin",
        authorTokenId: null,
      },
      select: { id: true, createdAt: true },
    });
  });

  it("stores a Reply written by a Member and leaves the Status alone", async () => {
    const db = fakeDb();

    await createComment({ ...input, visibility: "reviewer" }, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visibility: "reviewer",
          authorKind: "user",
        }) as unknown,
      }),
    );
    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it("ends Awaiting reply with a Reply, answered when it was written", async () => {
    const db = fakeDb();

    await createComment({ ...input, visibility: "reviewer" }, db);

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { awaitingReplySince: null, replyAnsweredAt: CREATED_AT },
    });
  });

  it("never touches Awaiting reply with an Internal note", async () => {
    const db = fakeDb();

    await createComment(input, db);

    expect(db.feedback.updateMany).not.toHaveBeenCalled();
  });

  it("keeps the body as written, `@name` included", async () => {
    const db = fakeDb();
    const body = "  @sam can you check this?\n";

    await createComment({ ...input, body }, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ body }) as unknown,
      }),
    );
  });

  it("falls back to the email when the Member has no name", async () => {
    const db = fakeDb({ membership: { user: { name: "", email: "a@b.co" } } });

    await createComment(input, db);

    expect(db.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ authorName: "a@b.co" }) as unknown,
      }),
    );
  });

  it("never changes the Feedback's Status", async () => {
    const db = fakeDb();

    await createComment(input, db);

    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty body", ""],
    ["a whitespace-only body", " \n\t "],
  ])("refuses %s", async (_case, body) => {
    const db = fakeDb();

    await expect(createComment({ ...input, body }, db)).rejects.toThrow(
      new BadRequestError("Write a comment first."),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly 10,000 characters", async () => {
    const db = fakeDb();

    await createComment({ ...input, body: "a".repeat(10_000) }, db);

    expect(db.comment.create).toHaveBeenCalled();
  });

  it("refuses a body over 10,000 characters", async () => {
    const db = fakeDb();

    await expect(
      createComment({ ...input, body: "a".repeat(10_001) }, db),
    ).rejects.toThrow(
      new BadRequestError("A comment is 10,000 characters at most."),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      createComment(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(createComment(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.member.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org_1", userId: "user_1" },
      }),
    );
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  describe("through an API token", () => {
    const asToken = {
      feedbackId: "feedback_1",
      body: "Fixed in `checkout/save.ts`.",
      visibility: "internal" as const,
      actor: { kind: "api" as const, apiTokenId: "token_1" },
      projectIds: ["project_1"],
    };

    it("stores the Comment with the token as author, never a Member", async () => {
      const db = fakeDb();

      await createComment(asToken, db);

      expect(db.comment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            authorKind: "api",
            authorUserId: null,
            authorTokenId: "token_1",
            authorName: "Release bot",
          }) as unknown,
        }),
      );
      expect(db.member.findFirst).not.toHaveBeenCalled();
    });

    it("ends Awaiting reply with a Reply", async () => {
      const db = fakeDb();

      await createComment({ ...asToken, visibility: "reviewer" }, db);

      expect(db.feedback.updateMany).toHaveBeenCalled();
    });

    it("reports a Feedback outside the covered Projects as not found", async () => {
      const db = fakeDb({ feedback: null });

      await expect(createComment(asToken, db)).rejects.toThrow(
        new NotFoundError("Feedback not found."),
      );
      expect(db.feedback.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "feedback_1", projectId: { in: ["project_1"] } },
        }),
      );
      expect(db.comment.create).not.toHaveBeenCalled();
    });
  });
});
